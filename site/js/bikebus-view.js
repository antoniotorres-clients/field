// The screen of a school bike bus project: in the project view, in the place of the project overview (kind.js). The
// survey tabs keep the usual analysis of each survey. Figures come from bikebus.js; every value from Kobo is inserted
// as text. The map shows the routes and stops that the line form traced; its coordinates never leave the browser.
import { $, el, NF, NF1, columns, hbars, drawTable, setTip } from './charts.js';
import { bikeBusFigures, BIKEBUS, addDays } from './bikebus.js';
import { share } from './report.js';
import { openReport } from './print.js';
import { createMap } from './map.js';
import { LOCALE, tx } from './i18n.js';

const COLORS = ['#2a6fb0', '#a8327a', '#2f9e6e', '#de791c', '#6a4fb3', '#8a6a48'];
const SCHOOL = '#3a3633';
const at = (day) => new Date(`${day}T00:00:00Z`);
const MONTH = new Intl.DateTimeFormat(LOCALE, { month: 'short', timeZone: 'UTC' });
const WEEKDAY = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', timeZone: 'UTC' });
const shortDay = (day) => (day ? `${at(day).getUTCDate()} ${MONTH.format(at(day))}` : '–');
const dayName = (day) => `${WEEKDAY.format(at(day))} ${shortDay(day)}`;
const capital = (t) => t.charAt(0).toLocaleUpperCase(LOCALE) + t.slice(1);
const plural = (n, one, many) => `${NF.format(n)} ${n === 1 ? one : many}`;
const pct = (n, base) => (base ? `${Math.round((100 * n) / base)}%` : '–');
const one = (v) => (v === null || v === undefined ? '–' : NF1.format(v));
const hhmm = (clock) => `${String(Math.floor(clock / 60) % 24).padStart(2, '0')}:${String(Math.floor(clock % 60)).padStart(2, '0')}`;

// The forms' answers, in the language of the page.
const NAMES = {
  reason: { weather: tx`mau tempo`, no_staff: tx`faltaram maquinistas`, strike: tx`greve`, holiday: tx`feriado ou dia sem aulas`, other: tx`outro motivo` },
  incident: { fall: tx`Queda`, mechanical: tx`Avaria`, car_conflict: tx`Conflito com um carro`, near_miss: tx`Quase-acidente`, delay: tx`Atraso`, unagreed_stop: tx`Saída numa paragem não combinada`, other: tx`Outra` },
  severity: { none: tx`sem ferimentos`, minor: tx`ferimento ligeiro`, medical: tx`assistência médica` },
  weather: { sunny: tx`Sol`, cloudy: tx`Nublado`, rain: tx`Chuva`, wind: tx`Vento`, cold: tx`Frio` },
  place: { sidewalk: tx`passeio`, square: tx`praça`, park: tx`jardim`, school_gate: tx`portão da escola`, other: tx`outro` },
  change: { first_time: tx`Estreia`, on_other_stop: tx`Entrou numa paragem que não é a sua`, off_other_stop: tx`Saiu numa paragem que não é a sua`,
    off_halfway: tx`Saiu a meio, a caminho da escola`, on_halfway: tx`Entrou a meio, a caminho de casa` },
};
const name = (list, code) => NAMES[list][code] ?? code ?? '–';
const DAYS = { mon: '2026-12-07', tue: '2026-12-08', wed: '2026-12-09', thu: '2026-12-10', fri: '2026-12-11', sat: '2026-12-12', sun: '2026-12-13' };
const days = (list) => (['mon', 'tue', 'wed', 'thu', 'fri'].every((d) => list.includes(d)) && list.length === 5 ? tx`segunda a sexta`
  : list.map((d) => WEEKDAY.format(at(DAYS[d] ?? '2026-12-07'))).join(', '));
const direction = (line) => (line.toSchool ? tx`Para a escola` : tx`Para casa`);

/* ---------- building blocks, as on the count screen ---------- */
function card(title, sub, ...body) {
  const c = el('div', 'card');
  const head = el('div', 'chead');
  const words = el('div');
  words.append(el('h3', null, title));
  if (sub) words.append(el('p', null, sub));
  head.append(words);
  c.append(head, ...body);
  return c;
}
// Text columns are left-aligned: their index in left.
function table(head, rows, { total, left = [], cls = '' } = {}) {
  const host = el('div', `ptable ${cls}`.trim());
  drawTable(host, { head, rows });
  for (const tr of host.querySelectorAll('tr')) for (const i of left) tr.children[i]?.classList.replace('num', 'txt');
  if (total) { const tr = el('tr', 'total'); total.forEach((c, i) => tr.append(el('td', !i ? null : left.includes(i) ? 'txt' : 'num', c))); host.querySelector('tbody').append(tr); }
  return host;
}
function sentence(parts, small) {
  const li = el('li');
  const body = el('div');
  // A short date ends in a full stop already ("6 nov."), so the sentence does not add another.
  for (const p of parts) if (!(p === '.' && body.textContent.endsWith('.'))) body.append(Array.isArray(p) ? el('b', null, p[0]) : p);
  if (small) body.append(el('small', null, small));
  li.append(body);
  return li;
}
function kpis(list) {
  const tiles = el('div', 'kpis');
  for (const [l, v, d] of list) { const k = el('div', 'kpi'); k.append(el('div', 'l', l), el('div', 'v', v), el('div', 'd', d)); tiles.append(k); }
  return tiles;
}
let colors = new Map(); // line code → colour, the same on the map, the tags and the charts
const tag = (line) => { const s = el('span', 'bbtag', line.code); s.style.setProperty('--c', colors.get(line.code) ?? SCHOOL); return s; };
const per1000 = (n, base) => (base ? NF1.format((1000 * n) / base) : '–');

/* ---------- the sections ---------- */
function overview(f) {
  const tiles = kpis([
    [tx`Viagens realizadas`, pct(f.done.length, f.planned.length), tx`${NF.format(f.done.length)} de ${plural(f.planned.length, tx`prevista`, tx`previstas`)}`],
    [tx`Viagens de crianças`, NF.format(f.childTrips), tx`uma criança numa viagem`],
    [tx`Crianças por viagem`, f.done.length ? NF1.format(f.childTrips / f.done.length) : '–', tx`em média, nas viagens feitas`],
    [tx`Km pedalados por crianças`, NF.format(Math.round(f.km)), tx`de cada paragem à escola, pelo traçado`],
    [tx`Crianças por adulto`, one(f.ratio), f.worst ? tx`no troço mais cheio; no pior dia, ${NF1.format(f.worst.ratio)}` : tx`no troço mais cheio`],
    [tx`Ocorrências`, NF.format(f.incidents.length), tx`${per1000(f.incidents.length, f.childTrips)} por 1000 viagens de crianças`],
  ]);
  const list = el('ul', 'flist');
  if (!f.done.length) list.append(sentence([tx`Ainda não há viagens feitas.`]));
  else {
    const ranked = f.perLine.filter((p) => p.perTrip !== null).sort((a, b) => b.perTrip - a.perTrip);
    if (ranked.length) list.append(sentence([tx`Linha com mais crianças: `, [`${ranked[0].line.code} (${ranked[0].line.school})`], tx`, com ${NF1.format(ranked[0].perTrip)} crianças por viagem.`],
      ranked.slice(1).map((p) => `${p.line.code}: ${NF1.format(p.perTrip)}`).join(' · ')));
    const toSchool = f.weeks.map((w) => w.trips.filter((t) => t.toSchool)).filter((ts) => ts.length).map((ts) => ts.reduce((n, t) => n + t.children, 0) / ts.length);
    if (toSchool.length >= 4) {
      const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
      list.append(sentence([tx`Na ida à escola, de `, [NF1.format(avg(toSchool.slice(0, 2)))], tx` crianças por viagem nas duas primeiras semanas para `, [NF1.format(avg(toSchool.slice(-2)))], tx` nas duas últimas.`],
        f.firstRides ? tx`${plural(f.firstRides, tx`estreia registada`, tx`estreias registadas`)} no período.` : null));
    }
    if (f.childTrips) list.append(sentence([tx`Raparigas: `, [share(f.girls, f.childTrips)], tx` das viagens de crianças.`]));
    const cancelled = f.trips.filter((t) => !t.done);
    if (cancelled.length || f.missing.length) {
      const reasons = Object.entries(Object.groupBy(cancelled, (t) => t.reason ?? 'other')).map(([r, ts]) => `${NF.format(ts.length)} ${name('reason', r)}`).join(', ');
      list.append(sentence([[plural(cancelled.length, tx`viagem cancelada`, tx`viagens canceladas`)], reasons ? ` (${reasons})` : '', tx` e ${plural(f.missing.length, tx`dia sem registo`, tx`dias sem registo`)}.`]));
    }
    const arrivals = f.done.filter((t) => t.late !== null);
    if (arrivals.length) {
      const before = arrivals.filter((t) => t.early !== null);
      list.append(sentence([tx`Chegadas à escola até ${BIKEBUS.late} minutos depois da hora prevista: `, [share(arrivals.filter((t) => t.late <= BIKEBUS.late).length, arrivals.length)], '.'],
        before.length ? tx`Antes do início das aulas: ${share(before.filter((t) => t.early >= 0).length, before.length)}.` : null));
    }
    if (f.withRatio.length) {
      const over = f.withRatio.filter((t) => t.ratio > BIKEBUS.ratio);
      list.append(sentence([tx`Viagens com mais de ${BIKEBUS.ratio} crianças por adulto no troço mais cheio: `, [share(over.length, f.withRatio.length)], '.'],
        over.length ? f.lines.map((l) => [l.code, over.filter((t) => t.line === l).length]).filter(([, n]) => n).map(([c, n]) => `${c}: ${NF.format(n)}`).join(' · ') : null));
    }
    const look = f.missing.length + f.duplicates.length + f.done.filter((t) => t.mismatch).length + f.mapChecks.length + unagreed(f).length;
    if (look) list.append(sentence([tx`A verificar: `, [plural(look, tx`caso`, tx`casos`)], tx`, no fim da página.`]));
  }
  const results = card(tx`Principais resultados`, tx`Escolhidos por regras fixas a partir das viagens registadas, sem IA.`, list);
  results.classList.add('findings');
  return [tiles, results];
}

function linesPart(f) {
  const rows = f.perLine.map((p) => [p.line.code, p.line.school || '–', direction(p.line), NF.format(p.line.stops.length), p.line.route.length > 1 ? `${NF1.format(p.line.km)} km` : '–',
    days(p.line.weekdays), `${NF.format(p.done)} / ${NF.format(p.planned)}`, one(p.perTrip), NF.format(p.line.enrolled), p.line.pupils ? pct(p.line.enrolled, p.line.pupils) : '–']);
  const lines = card(tx`Linhas`, tx`Última versão de cada linha. Adesão: crianças inscritas na linha face aos alunos da escola.`,
    table([tx`Linha`, tx`Escola`, tx`Sentido`, tx`Paragens`, tx`Extensão`, tx`Dias`, tx`Feitas / previstas`, tx`Crianças por viagem`, tx`Inscritas`, tx`Adesão`], rows, { left: [1, 2, 5] }));
  const profiles = el('div', 'pair');
  for (const p of f.perLine.filter((x) => x.done)) {
    const items = p.profile.map((x, i) => {
      const atSchool = x.stop.school && p.line.toSchool;
      const value = atSchool ? x.off : x.board;
      return { label: atSchool ? tx`Escola` : String(i + 1), value: Math.round(10 * value) / 10,
        tip: [{ v: atSchool ? tx`${NF1.format(x.off)} chegaram` : tx`${NF1.format(x.board)} a bordo à saída`, l: `${i + 1} · ${x.stop.name} · +${NF1.format(x.on)} −${NF1.format(x.off)}` }] };
    });
    const host = el('div');
    columns(host, items, 160);
    const legend = el('p', 'note', p.profile.map((x, i) => `${x.stop.school && p.line.toSchool ? tx`Escola` : i + 1} ${x.stop.name}`).join(' · '));
    const c = card(tx`Perfil de carga: ${p.line.code}`, p.line.toSchool ? tx`Crianças a bordo à saída de cada paragem; na escola, as que chegaram. Média das viagens feitas.`
      : tx`Crianças a bordo à saída de cada paragem, da escola para casa. Média das viagens feitas.`, host, legend);
    c.querySelector('h3').prepend(tag(p.line), ' ');
    profiles.append(c);
  }
  return [lines, profiles];
}

function stopsPart(f) {
  const rows = [];
  for (const line of f.lines) {
    const per = f.perLine.find((p) => p.line === line);
    for (const x of per.profile) {
      const s = x.stop;
      const used = line.toSchool ? x.on : x.off;
      rows.push([`${line.code} · ${s.name}`, s.school ? tx`escola` : s.km === null ? '–' : `${NF1.format(s.km)} km`, name('place', s.place), s.crossing ? tx`sim` : '–',
        s.school ? '–' : s.expected === null ? '–' : NF.format(s.expected), s.school || !per.done ? '–' : NF1.format(used), s.school || !s.expected || !per.done ? '–' : pct(used, s.expected)]);
    }
  }
  return [card(tx`Paragens`, tx`Inscritas: crianças da paragem, segundo a coordenação. Uso: média por viagem face às inscritas. Na ida conta quem entra; no regresso, quem sai.`,
    table([tx`Paragem`, tx`Até à escola`, tx`Local`, tx`Travessia sem semáforos`, tx`Inscritas`, tx`Média por viagem`, tx`Uso`], rows, { left: [2] }))];
}

function calendar(f) {
  const mondays = f.weeks.map((w) => w.monday);
  const box = el('div', 'bbcal');
  box.style.setProperty('--weeks', mondays.length);
  const head = el('div', 'bbrow head');
  head.append(el('span'), ...mondays.map((m) => el('span', null, shortDay(m))));
  box.append(head);
  for (const line of f.lines) {
    const row = el('div', 'bbrow');
    const label = el('span');
    label.append(tag(line));
    row.append(label);
    for (const m of mondays) {
      const week = el('span', 'bbweek');
      for (let i = 0; i < 5; i++) {
        const d = addDays(m, i);
        const p = f.planned.find((x) => x.line === line && x.date === d);
        const extra = f.extra.find((t) => t.line === line && t.date === d);
        const trip = p?.trip ?? extra;
        const cell = el('i', !trip ? (p ? 'missing' : 'off') : trip.done ? 'done' : 'cancelled');
        if (trip?.done) cell.style.opacity = String(0.35 + 0.65 * Math.min(1, trip.children / Math.max(1, line.enrolled)));
        setTip(cell, [{ v: !trip ? (p ? tx`sem registo` : tx`sem viagem prevista`) : trip.done ? plural(trip.children, tx`criança`, tx`crianças`) : tx`cancelada: ${name('reason', trip.reason)}`,
          l: `${line.code} · ${dayName(d)}` }]);
        week.append(cell);
      }
      row.append(week);
    }
    box.append(row);
  }
  const legend = el('p', 'note bblegend');
  for (const [cls, t] of [['done', tx`feita, mais escura com mais crianças`], ['cancelled', tx`cancelada`], ['missing', tx`sem registo`], ['off', tx`sem viagem prevista`]]) legend.append(el('i', cls), ` ${t} `);
  const scroll = el('div', 'bbscroll');
  scroll.append(box);
  return card(tx`Calendário`, tx`Cada quadrado é um dia útil, de segunda a sexta.`, scroll, legend);
}

function tripsPart(f) {
  const weekly = el('div');
  columns(weekly, f.weeks.map((w) => {
    const ts = w.trips.filter((t) => t.toSchool);
    const v = ts.length ? ts.reduce((n, t) => n + t.children, 0) / ts.length : 0;
    return { label: shortDay(w.monday), value: Math.round(10 * v) / 10, tip: [{ v: tx`${NF1.format(v)} crianças por viagem`, l: tx`semana de ${shortDay(w.monday)} · ${plural(ts.length, tx`viagem`, tx`viagens`)}` }] };
  }), 170);
  const arrivals = f.done.filter((t) => t.late !== null);
  const bands = [[tx`Antes ou à hora`, (x) => x <= 0], [tx`Até ${BIKEBUS.late} min depois`, (x) => x > 0 && x <= BIKEBUS.late],
    [tx`${BIKEBUS.late} a ${2 * BIKEBUS.late} min depois`, (x) => x > BIKEBUS.late && x <= 2 * BIKEBUS.late], [tx`Mais de ${2 * BIKEBUS.late} min depois`, (x) => x > 2 * BIKEBUS.late]];
  const punct = el('div');
  hbars(punct, bands.map(([label, ok]) => { const n = arrivals.filter((t) => ok(t.late)).length; return { label, value: n, display: share(n, arrivals.length), tip: [{ v: share(n, arrivals.length), l: label }] }; }));
  const weather = Object.entries(Object.groupBy(f.done.filter((t) => t.weather), (t) => t.weather))
    .map(([w, ts]) => [name('weather', w), NF.format(ts.length), NF1.format(ts.reduce((n, t) => n + t.children, 0) / ts.length)]);
  const cancelled = f.trips.filter((t) => !t.done);
  const reasons = Object.entries(Object.groupBy(cancelled, (t) => t.reason ?? 'other'))
    .map(([r, ts]) => [capital(name('reason', r)), NF.format(ts.length), ts.map((t) => `${shortDay(t.date)} ${t.code}`).join(', ')]);
  const pair = el('div', 'pair');
  pair.append(card(tx`Pontualidade`, tx`Chegada à escola face à hora prevista, pela hora do telemóvel ao contar a chegada`, arrivals.length ? punct : el('p', 'muted', tx`Ainda sem chegadas à escola com hora.`)),
    card(tx`Por tempo`, tx`Viagens feitas e crianças por viagem`, table([tx`Tempo`, tx`Viagens`, tx`Crianças por viagem`], weather)));
  return [calendar(f), card(tx`Crianças por viagem, semana a semana`, tx`Viagens para a escola; a semana começa à segunda-feira`, weekly), pair,
    card(tx`Viagens canceladas`, null, cancelled.length ? table([tx`Motivo`, tx`Viagens`, tx`Quando`], reasons, { left: [2], cls: 'sessions' }) : el('p', 'muted', tx`Nenhuma viagem foi cancelada.`))];
}

const unagreed = (f) => f.changes.filter((c) => ['off_other_stop', 'off_halfway'].includes(c.what) && c.agreed !== 'yes');

function safetyPart(f) {
  const bands = [[tx`Até ${BIKEBUS.ratio} crianças por adulto`, (r) => r <= BIKEBUS.ratio], [tx`Mais de ${BIKEBUS.ratio} até ${BIKEBUS.crowded}`, (r) => r > BIKEBUS.ratio && r <= BIKEBUS.crowded], [tx`Mais de ${BIKEBUS.crowded}`, (r) => r > BIKEBUS.crowded]];
  const ratio = el('div');
  hbars(ratio, bands.map(([label, ok]) => { const n = f.withRatio.filter((t) => ok(t.ratio)).length; return { label, value: n, display: share(n, f.withRatio.length), tip: [{ v: share(n, f.withRatio.length), l: label }] }; }));
  const incidents = f.incidents.length
    ? table([tx`Dia`, tx`Linha`, tx`Tipo`, tx`Gravidade`, tx`O que aconteceu`], f.incidents.map((x) => [shortDay(x.trip.date), x.trip.code, name('incident', x.kind), name('severity', x.severity), x.note || '–']), { left: [1, 2, 3, 4], cls: 'sessions' })
    : el('p', 'muted', tx`Nenhuma ocorrência registada.`);
  const moved = f.changes.filter((c) => c.what !== 'first_time');
  const changes = moved.length
    ? table([tx`Dia`, tx`Linha`, tx`O que foi diferente`, tx`Paragem`, tx`Crianças`, tx`Combinado com os pais`], moved.map((c) => [shortDay(c.trip.date), c.trip.code, name('change', c.what), c.place?.name ?? c.stop, NF.format(c.count),
      c.agreed === 'yes' ? tx`sim` : c.agreed === 'no' ? tx`não` : '–']), { left: [1, 2, 3, 5], cls: 'sessions' })
    : el('p', 'muted', tx`Todas as crianças entraram e saíram nas suas paragens.`);
  return [kpis([
    [tx`Ocorrências`, NF.format(f.incidents.length), tx`${per1000(f.incidents.length, f.childTrips)} por 1000 viagens de crianças`],
    [tx`Com ferimentos`, NF.format(f.incidents.filter((x) => x.severity && x.severity !== 'none').length), tx`${NF.format(f.incidents.filter((x) => x.severity === 'medical').length)} com assistência médica`],
    [tx`Adultos por viagem`, one(f.adults), tx`maquinistas e pais que pedalaram`],
    [tx`Mudanças de paragem`, NF.format(moved.reduce((n, c) => n + c.count, 0)), tx`${NF.format(unagreed(f).reduce((n, c) => n + c.count, 0))} sem acordo dos pais`],
  ]), card(tx`Crianças por adulto`, tx`No troço mais cheio de cada viagem. Os pais que se juntaram contam para a viagem toda.`, f.withRatio.length ? ratio : el('p', 'muted', tx`Ainda sem viagens com adultos registados.`)),
  card(tx`Ocorrências`, tx`Registadas pelo maquinista no fim da viagem`, incidents),
  card(tx`Fora da paragem habitual`, tx`Cada criança conta onde entrou ou saiu; aqui fica o porquê.`, changes)];
}

function impactPart(f) {
  let run = 0;
  const km = el('div');
  columns(km, f.weeks.map((w) => { run += w.km; return { label: shortDay(w.monday), value: Math.round(run), tip: [{ v: tx`${NF.format(Math.round(run))} km acumulados`, l: tx`semana de ${shortDay(w.monday)}: +${NF.format(Math.round(w.km))} km` }] }; }), 170);
  const first = el('div');
  columns(first, f.weeks.map((w) => ({ label: shortDay(w.monday), value: w.firstRides, tip: [{ v: plural(w.firstRides, tx`estreia`, tx`estreias`), l: tx`semana de ${shortDay(w.monday)}` }] })), 170);
  const pair = el('div', 'pair');
  pair.append(card(tx`Quilómetros acumulados`, tx`Pedalados por crianças, semana a semana`, km), card(tx`Estreias por semana`, tx`Crianças que vieram pela primeira vez`, first));
  const note = el('p', 'help', tx`Carros evitados e CO₂ precisam de saber como as crianças iam antes para a escola: virão de um inquérito às famílias. Os quilómetros seguem o traçado, da paragem de cada criança até à escola ou da escola até à paragem.`);
  return [kpis([
    [tx`Km pedalados por crianças`, NF.format(Math.round(f.km)), f.childTrips ? tx`${NF1.format(f.km / f.childTrips)} km por viagem de criança` : ''],
    [tx`Horas de atividade física`, NF.format(Math.round(f.minutes / 60)), f.childTrips ? tx`${NF.format(Math.round(f.minutes / f.childTrips))} minutos por viagem de criança` : ''],
    [tx`Raparigas`, pct(f.girls, f.childTrips), tx`das viagens de crianças`],
    [tx`Estreias`, NF.format(f.firstRides), tx`crianças que vieram pela primeira vez`],
  ]), pair, note];
}

const CHECK = {
  no_route: (c) => [tx`Linha sem traçado: `, [c.line.code], '.', tx`Traça o percurso no formulário das linhas.`],
  no_point: (c) => [tx`Paragem sem localização: `, [`${c.line.code} · ${c.stop.name}`], '.', tx`Marca o ponto no formulário das linhas.`],
  off_route: (c) => [tx`Paragem longe do traçado: `, [`${c.line.code} · ${c.stop.name}`], tx`, a ${NF.format(Math.round(c.metres))} m.`, tx`Confirma o ponto da paragem ou o percurso.`],
  route_not_at_school: (c) => [tx`O traçado não chega à escola: `, [c.line.code], tx`, acaba a ${NF.format(Math.round(c.metres))} m.`, tx`O percurso deve ligar as paragens à escola.`],
};
function checkPart(f) {
  const list = el('ul', 'flist');
  for (const c of f.mapChecks) { const [a, b, rest, small] = CHECK[c.kind](c); list.append(sentence([a, b, rest], small)); }
  for (const t of f.done.filter((x) => x.mismatch)) list.append(sentence([tx`Contagens que não batem: `, [`${t.code}, ${shortDay(t.date)}`], tx`: entraram ${NF.format(t.children)}, saíram ${NF.format(t.arrived)}.`], tx`Confirma com o maquinista se alguém saiu ou entrou a meio.`));
  for (const p of f.missing) list.append(sentence([tx`Dia sem registo: `, [`${p.line.code}, ${dayName(p.date)}`], '.'], tx`A linha devia ter saído. Falta a viagem ou o cancelamento.`));
  for (const d of f.duplicates) list.append(sentence([tx`Viagem enviada ${NF.format(d.copies)} vezes: `, [`${d.trip.code}, ${shortDay(d.trip.date)}`], '.'], tx`Conta só a mais recente.`));
  for (const t of f.extra) list.append(sentence([tx`Viagem fora dos dias da linha: `, [`${t.code}, ${dayName(t.date)}`], '.'], t.line ? tx`Conta nos totais, mas não na realização.` : tx`A linha não está no formulário das linhas.`));
  for (const c of unagreed(f)) list.append(sentence([tx`Saída sem acordo dos pais: `, [`${c.trip.code}, ${shortDay(c.trip.date)}`], c.place ? ` · ${c.place.name}` : '', '.']));
  if (!list.children.length) list.append(el('p', 'muted', tx`Nada a verificar.`));
  const c = card(tx`Viagens e linhas a verificar`, tx`Encontradas por regras fixas. Nada é alterado: o KoboToolbox continua a ser a fonte.`, list);
  c.classList.add('findings');
  return [c];
}

/* ---------- the map: every line to school, its stops, the schools ---------- */
// A line home that runs over the stops of its line to school, in reverse, is not drawn again.
const map = { key: null, view: null, opening: 0, data: null };
function mapData(f) {
  const drawn = f.lines.filter((l) => l.route.length > 1 && (l.toSchool || !sameAsOutbound(f, l)));
  const points = [];
  const seen = new Set();
  for (const line of drawn) {
    for (const s of line.stops) {
      if (!s.point || seen.has(s.id || `${line.code} ${s.order}`)) continue;
      seen.add(s.id || `${line.code} ${s.order}`);
      points.push({ lat: s.point[0], lon: s.point[1], color: s.school ? SCHOOL : colors.get(line.code), radius: s.school ? 9 : 5.5, stop: s,
        lines: f.lines.filter((l) => l.stops.some((x) => x.id === s.id)).map((l) => l.code) });
    }
  }
  return { points, lines: drawn.map((l) => ({ coords: l.route.map(([a, b]) => [b, a]), color: colors.get(l.code), dashed: !l.toSchool })), drawn };
}
function sameAsOutbound(f, line) {
  const out = f.lines.find((l) => l.code === line.outbound && l.toSchool);
  return !!out && out.stops.map((s) => s.id).join() === line.stops.map((s) => s.id).reverse().join();
}
function closeMap() {
  map.opening++;
  map.view?.remove();
  Object.assign(map, { key: null, view: null });
}
// The map is made once its box is on the screen: a hidden box has no size to fit the lines in.
async function drawMap(f, key) {
  map.data = mapData(f);
  const legend = $('#bbMapLegend');
  legend.replaceChildren();
  for (const line of map.data.drawn) legend.append(tag(line), ` ${line.school || '–'}${line.toSchool ? '' : tx` (volta)`}  `);
  $('#bbMapNote').textContent = map.data.lines.length ? tx`Traçado de cada linha e as suas paragens, do formulário das linhas. A escola é o círculo escuro. A volta pelo mesmo caminho não se repete.`
    : tx`As linhas ainda não têm traçado. O mapa aparece quando o formulário das linhas tiver o percurso.`;
  $('#bbMapPanel').hidden = !map.data.lines.length;
  if (!map.data.lines.length) { closeMap(); return; }
  if (map.key === key && map.view) return;
  closeMap();
  const mine = map.opening;
  map.key = key;
  const canvas = $('#bbMapCanvas');
  if (!canvas.clientWidth) await new Promise((done) => { const o = new ResizeObserver(() => { if (canvas.clientWidth) { o.disconnect(); done(); } }); o.observe(canvas); });
  if (mine !== map.opening) return;
  try {
    const view = await createMap(canvas, { points: map.data.points, lines: map.data.lines, base: $('#bbMapBase').value,
      describe: (p) => [p.stop.name, p.stop.school ? tx`Escola · ${p.lines.join(', ')}` : p.lines.join(', '), p.stop.planned !== null ? tx`Hora prevista ${hhmm(p.stop.planned)}` : ''].filter(Boolean),
      onNotice: (t) => { if (mine === map.opening) $('#bbMapNotice').textContent = t; } });
    if (mine !== map.opening) { view.remove(); return; }
    map.view = view;
  } catch {
    if (mine === map.opening) { closeMap(); $('#bbMapNotice').textContent = tx`Não foi possível abrir o mapa neste navegador.`; }
  }
}

/* ---------- drawing ---------- */
let shown = null; // { key, name, figures, uid } of the project on the screen

// surveys: [{ uid, title, form, subs }] of the project. Returns the figures.
export function drawBikeBus({ key, name: projectName, surveys, uid }) {
  const f = bikeBusFigures(surveys);
  colors = new Map(f.lines.map((l, i) => [l.code, COLORS[i % COLORS.length]]));
  for (const l of f.lines) if (!l.toSchool && colors.has(l.outbound)) colors.set(l.code, colors.get(l.outbound));
  shown = { key, name: projectName, figures: f, uid };
  $('#bbNote').textContent = tx`${projectName}: ${plural(f.lines.length, tx`linha`, tx`linhas`)} e ${plural(f.trips.length, tx`viagem registada`, tx`viagens registadas`)}.`;
  $('#bbOverviewBody').replaceChildren(...overview(f));
  $('#bbLinesBody').replaceChildren(...linesPart(f));
  $('#bbStopsBody').replaceChildren(...stopsPart(f));
  $('#bbTripsBody').replaceChildren(...tripsPart(f));
  $('#bbSafetyBody').replaceChildren(...safetyPart(f));
  $('#bbImpactBody').replaceChildren(...impactPart(f));
  $('#bbCheckBody').replaceChildren(...checkPart(f));
  drawMap(f, key);
  readyPdf();
  return f;
}

// The hero over the menu, in the project view of a bike bus project: [eyebrow, title, meta, number, label, small].
export function bikeBusHero({ key, name: projectName }) {
  const f = shown?.key === key ? shown.figures : null;
  return [tx`Comboios de bicicleta do projeto`, projectName,
    f ? [plural(f.lines.length, tx`linha`, tx`linhas`), plural(f.schools.length, tx`escola`, tx`escolas`), f.first ? tx`${shortDay(f.first)} a ${shortDay(f.last)} ${f.last.slice(0, 4)}` : tx`Ainda sem viagens`] : [],
    f ? NF.format(f.childTrips) : '–', f?.childTrips === 1 ? tx`viagem de criança` : tx`viagens de crianças`, f ? tx`à data da última sincronização` : ''];
}

export const bikeBusMapImage = () => map.view?.image();

let pdfReady = false;
function readyPdf() {
  if (pdfReady) return;
  pdfReady = true;
  $('#bbPdf').addEventListener('click', () => shown && openReport({ uid: `comboio ${shown.key}`, title: shown.name, mapImage: bikeBusMapImage }));
  $('#bbMapBase').addEventListener('change', () => map.view?.setBase($('#bbMapBase').value));
}
