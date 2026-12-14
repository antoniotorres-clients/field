// The invented school bike bus study of the demo: the line form and the trip form of the bike bus contract, as the Kobo
// API would return them, and its visit. Two invented schools in Alvalade, Lisbon, with four lines to school and one line
// home. Routes follow real streets (cycling routes over OpenStreetMap data, worked out once, between invented points);
// schools, children, counts and notes are made up. The seed is fixed, so only the dates change: ten school weeks, the
// last trip on the last weekday before today. The page itself classifies the project (kind.js) and opens the bike bus
// screen; this file only supplies data and words. Loaded only by demo.js. Pure: no DOM, no network.
import { dice } from './demo-data.js';
import { tx } from './i18n.js';

const DAY = 86400000;
export const PROJECT = 'DEMO - T003 Alvalade';
const LINES_UID = 'aDemoBikeLines';
const TRIPS_UID = 'aDemoBikeTrips';
const WEEKS = 10;

/* ---------- forms, with the field names of the contract ---------- */
const field = (type, name, label, more = {}) => ({ type, name, ...(label && { label: [label] }), ...more });
const calc = (name, calculation) => ({ type: 'calculate', name, calculation });
const one = (name, list, label, more) => field('select_one', name, label, { select_from_list_name: list, required: true, ...more });
const block = (kind, name, label, rows, more) => [field(`begin_${kind}`, name, label, more), ...rows, { type: `end_${kind}` }];
const look = (what) => `pulldata('stops', '${what}', 'name', concat(\${line}, '-', \${order}))`;
const ON = "(${direction} = 'to_school' and ${role} != 'terminal') or (${direction} = 'from_school' and ${role} = 'origin')";
const OFF = "(${direction} = 'from_school' and ${role} != 'origin') or (${direction} = 'to_school' and ${role} = 'terminal')";
const TIMES = [{ type: 'start', name: 'start' }, { type: 'end', name: 'end' }];

const LINE_FORM = [
  ...TIMES, calc('bb_contract', "'1'"),
  field('text', 'line_code', tx`Código da linha`, { required: true }), one('direction', 'direction', tx`Sentido`),
  field('text', 'outbound_line', tx`Código da linha de ida que esta volta acompanha`, { relevant: "${direction} = 'from_school'" }),
  field('text', 'school', tx`Escola`, { required: true }), field('integer', 'school_pupils', tx`Alunos do primeiro ciclo na escola (opcional)`),
  field('time', 'school_start', tx`Hora de entrada na escola`, { relevant: "${direction} = 'to_school'" }),
  field('time', 'school_end', tx`Hora de saída da escola`, { relevant: "${direction} = 'from_school'" }),
  field('select_multiple', 'weekdays', tx`Dias em que a linha circula`, { select_from_list_name: 'weekdays', required: true }),
  one('status', 'line_status', tx`Estado da linha`), field('date', 'valid_from', tx`Em vigor desde`, { required: true }),
  field('geotrace', 'route', tx`Percurso, no sentido da viagem`, { required: true }),
  ...block('repeat', 'stops', tx`Paragem`, [
    calc('order', 'position(..)'), field('text', 'stop_id', tx`Código da paragem`, { required: true }), field('text', 'stop_name', tx`Nome da paragem`, { required: true }),
    field('geopoint', 'point', tx`Local da paragem`, { required: true }), field('time', 'planned', tx`Hora prevista`, { required: true }),
    one('place', 'place', tx`Tipo de local`), one('crossing', 'yes_no', tx`Para chegar aqui, as crianças têm de atravessar uma rua sem semáforos?`),
  ]),
];
const TRIP_FORM = [
  ...TIMES, calc('bb_contract', "'1'"), calc('source', "'kobocollect'"),
  ...block('group', 'setup', tx`Viagem`, [
    field('select_one_from_file', 'line', tx`Linha`, { file: 'lines.csv', required: true }), field('date', 'trip_date', tx`Data`, { required: true }),
    one('status', 'trip_status', tx`A viagem realizou-se?`), one('cancel_reason', 'cancel_reason', tx`Porque foi cancelada?`, { relevant: "${status} = 'cancelled'" }),
  ]),
  calc('direction', "pulldata('lines', 'direction', 'name', ${line})"), calc('n_stops', "pulldata('lines', 'n_stops', 'name', ${line})"),
  ...block('repeat', 'stops', tx`Paragem`, [
    calc('order', 'position(..)'), ...['stop_id', 'stop_name', 'planned', 'role', 'expected'].map((name) => calc(name, look(name))),
    field('integer', 'girls_on', tx`Entraram: raparigas`, { relevant: ON, required: true }), field('integer', 'boys_on', tx`Entraram: rapazes`, { relevant: ON, required: true }),
    field('integer', 'girls_off', tx`Saíram: raparigas`, { relevant: OFF, required: true }), field('integer', 'boys_off', tx`Saíram: rapazes`, { relevant: OFF, required: true }),
    calc('on_n', 'coalesce(${girls_on}, 0) + coalesce(${boys_on}, 0)'), calc('off_n', 'coalesce(${girls_off}, 0) + coalesce(${boys_off}, 0)'),
    calc('time', "if(${on_n} + ${off_n} > 0, once(now()), '')"),
  ], { relevant: "${status} = 'done'" }),
  calc('total_on', 'sum(${on_n})'), calc('total_off', 'sum(${off_n})'),
  ...block('group', 'wrapup', tx`Depois da viagem`, [
    field('integer', 'leaders', tx`Maquinistas`, { required: true }), field('integer', 'adults', tx`Outros adultos que pedalaram com o comboio (pais, voluntários)`, { required: true }),
    one('weather', 'weather', tx`Tempo`), one('has_changes', 'yes_no', tx`Houve estreias, mudanças de paragem, ou alguém saiu ou entrou a meio?`),
    one('has_incidents', 'yes_no', tx`Houve alguma ocorrência?`),
  ], { relevant: "${status} = 'done'" }),
  ...block('repeat', 'changes', tx`O que foi diferente`, [
    one('what', 'change_kind', tx`O que aconteceu?`), field('select_one_from_file', 'stop', tx`Em que paragem?`, { file: 'stops.csv', required: true }),
    field('integer', 'count', tx`Quantas crianças?`, { required: true }),
    one('agreed', 'yes_no', tx`Foi combinado com os pais?`, { relevant: "${what} = 'off_other_stop' or ${what} = 'off_halfway'" }),
    field('select_multiple', 'reason', tx`Porquê? (se souberes)`, { select_from_list_name: 'other_reason', relevant: "${what} = 'off_other_stop' or ${what} = 'on_other_stop'" }),
  ], { relevant: "${has_changes} = 'yes'" }),
  ...block('repeat', 'incidents', tx`Ocorrência`, [
    one('kind', 'incident_kind', tx`Tipo`), one('severity', 'severity', tx`Gravidade`),
    field('geopoint', 'point', tx`Local (opcional, no mapa)`), field('text', 'note', tx`O que aconteceu`),
  ], { relevant: "${has_incidents} = 'yes'" }),
];
const LISTS = {
  direction: { to_school: tx`Para a escola (ida)`, from_school: tx`Da escola para casa (volta)` },
  yes_no: { yes: tx`Sim`, no: tx`Não` },
  weekdays: { mon: tx`Segunda`, tue: tx`Terça`, wed: tx`Quarta`, thu: tx`Quinta`, fri: tx`Sexta` },
  line_status: { active: tx`Ativa`, suspended: tx`Suspensa`, closed: tx`Encerrada` },
  place: { sidewalk: tx`Passeio`, square: tx`Praça ou largo`, park: tx`Jardim ou parque`, school_gate: tx`Portão da escola`, other: tx`Outro` },
  trip_status: { done: tx`Sim`, cancelled: tx`Não, foi cancelada` },
  cancel_reason: { weather: tx`Mau tempo`, no_staff: tx`Faltaram maquinistas`, strike: tx`Greve`, holiday: tx`Feriado ou dia sem aulas`, other: tx`Outro` },
  weather: { sunny: tx`Sol`, cloudy: tx`Nublado`, rain: tx`Chuva`, wind: tx`Vento`, cold: tx`Frio` },
  change_kind: { first_time: tx`Estreia: veio pela primeira vez`, on_other_stop: tx`Entrou numa paragem que não é a sua`, off_other_stop: tx`Saiu numa paragem que não é a sua`,
    off_halfway: tx`Saiu a meio, a caminho da escola`, on_halfway: tx`Entrou a meio, a caminho de casa` },
  other_reason: { family: tx`Casa de familiares ou amigos`, activity: tx`Atividade ou ATL`, other: tx`Outro` },
  incident_kind: { fall: tx`Queda`, mechanical: tx`Avaria`, car_conflict: tx`Conflito com um carro`, near_miss: tx`Quase-acidente`, delay: tx`Atraso`,
    unagreed_stop: tx`Saída numa paragem não combinada`, other: tx`Outra` },
  severity: { none: tx`Sem ferimentos`, minor: tx`Ferimento ligeiro`, medical: tx`Precisou de assistência médica` },
};
const choicesOf = (lists) => lists.flatMap((list) => Object.entries(LISTS[list]).map(([name, label]) => ({ list_name: list, name, label: [label] })));

/* ---------- lines ---------- */
// Stops in travel order, the school last: [lat, lon, street]. Routes: lat, lon, lat, lon...
const ROUTES = {
  'AZU-1': {
    stops: [[38.75793,-9.13774,'Rua Reinaldo Ferreira'],[38.7541,-9.13773,'Avenida Santa Joana Princesa'],[38.75407,-9.14104,'Avenida da Igreja'],[38.75157,-9.14191,'Rua Maria Amália Vaz de Carvalho'],[38.74989,-9.14395,'Rua António Patrício']],
    route: [38.75793,-9.13774,38.75765,-9.13787,38.75755,-9.13792,38.75744,-9.13792,38.75726,-9.13769,38.75712,-9.13761,38.75706,-9.13757,38.7567,-9.13737,38.75655,-9.1372,38.75646,-9.1371,38.75633,-9.13695,38.75624,-9.1368,38.7562,-9.13666,38.75616,-9.13633,38.75614,-9.13618,38.75587,-9.13623,38.75579,-9.13625,38.75564,-9.13628,38.75535,-9.13633,38.7552,-9.13639,38.75509,-9.13644,38.75501,-9.13645,38.75489,-9.13641,38.75477,-9.13643,38.75461,-9.13646,38.75457,-9.13647,38.75443,-9.13649,38.7543,-9.13652,38.75413,-9.13659,38.75395,-9.13681,38.75388,-9.13701,38.75387,-9.13714,38.75388,-9.13727,38.75391,-9.1374,38.75394,-9.13751,38.75408,-9.13772,38.7541,-9.13773,38.75428,-9.13785,38.75468,-9.13806,38.75478,-9.13811,38.75482,-9.13813,38.75516,-9.13831,38.75502,-9.13881,38.755,-9.13886,38.75494,-9.13898,38.75487,-9.1391,38.75475,-9.13911,38.75422,-9.14058,38.75419,-9.14068,38.75407,-9.14104,38.75397,-9.14134,38.75395,-9.14141,38.75373,-9.14208,38.7537,-9.14215,38.75356,-9.14259,38.75348,-9.14284,38.75345,-9.14292,38.75336,-9.14287,38.75293,-9.14264,38.75157,-9.14191,38.75142,-9.14219,38.75137,-9.14232,38.75123,-9.14277,38.75119,-9.14288,38.75115,-9.14299,38.75035,-9.14255,38.7503,-9.14269,38.74993,-9.14381,38.74989,-9.14395],
  },
  'AZU-2': {
    stops: [[38.74822,-9.13498,'Rua dos Lagares D\'El-Rei'],[38.74793,-9.138,'Rua Doutor Gama Barros'],[38.74849,-9.14142,'Avenida de Roma'],[38.74989,-9.14395,'Rua António Patrício']],
    route: [38.74822,-9.13498,38.74823,-9.13509,38.74826,-9.13518,38.74836,-9.13535,38.74848,-9.13556,38.74839,-9.13564,38.74829,-9.13577,38.74815,-9.13594,38.74801,-9.1361,38.74801,-9.13618,38.74799,-9.13645,38.74799,-9.13662,38.74798,-9.13675,38.74796,-9.13732,38.74793,-9.138,38.7479,-9.13865,38.7479,-9.13877,38.74789,-9.13889,38.74785,-9.13986,38.74695,-9.13988,38.74678,-9.14038,38.74675,-9.14049,38.74688,-9.14055,38.7475,-9.14089,38.74849,-9.14142,38.74888,-9.1416,38.74889,-9.14161,38.74909,-9.1417,38.74916,-9.14174,38.74937,-9.14182,38.74936,-9.14202,38.74935,-9.14216,38.74934,-9.14234,38.74939,-9.14247,38.74935,-9.14285,38.74938,-9.14286,38.74948,-9.14288,38.74953,-9.1431,38.74951,-9.14326,38.74948,-9.14342,38.74946,-9.14357,38.74955,-9.14365,38.74972,-9.1437,38.74993,-9.14381,38.74989,-9.14395],
  },
  'JAC-1': {
    stops: [[38.75589,-9.13502,'Rua Professor Veiga Beirão'],[38.75684,-9.13975,'Rua Ricardo Jorge'],[38.75815,-9.14354,'Rua das Murtas'],[38.76103,-9.147,'Rua das Murtas'],[38.75803,-9.14989,'Rua das Murtas']],
    route: [38.75589,-9.13502,38.75593,-9.13545,38.75555,-9.13551,38.75563,-9.13616,38.75564,-9.13628,38.75579,-9.13625,38.75587,-9.13623,38.75614,-9.13618,38.75616,-9.13633,38.7562,-9.13666,38.75624,-9.1368,38.75633,-9.13695,38.75646,-9.1371,38.75655,-9.1372,38.7567,-9.13737,38.75706,-9.13757,38.75712,-9.13761,38.75726,-9.13769,38.75744,-9.13792,38.7574,-9.13805,38.75731,-9.13831,38.75728,-9.1384,38.75706,-9.13907,38.75704,-9.13914,38.75684,-9.13975,38.75679,-9.1399,38.75673,-9.14008,38.75691,-9.14018,38.75708,-9.14027,38.75733,-9.1404,38.75784,-9.14068,38.75791,-9.14071,38.758,-9.14073,38.75814,-9.1408,38.75818,-9.14082,38.75824,-9.14091,38.75822,-9.141,38.7582,-9.14123,38.75807,-9.14163,38.75805,-9.14168,38.75798,-9.14181,38.75791,-9.14203,38.75785,-9.14225,38.75769,-9.14272,38.75758,-9.14307,38.75753,-9.14321,38.7576,-9.14325,38.75815,-9.14354,38.76034,-9.14469,38.76039,-9.14472,38.76042,-9.14478,38.76095,-9.1459,38.76097,-9.14597,38.761,-9.14604,38.76102,-9.14611,38.76104,-9.1462,38.76106,-9.14627,38.76107,-9.14635,38.76108,-9.14643,38.76108,-9.14652,38.76108,-9.14661,38.76108,-9.1467,38.76107,-9.14678,38.76106,-9.14686,38.76105,-9.14694,38.76103,-9.147,38.7608,-9.14773,38.76073,-9.14794,38.76071,-9.14802,38.76053,-9.14856,38.7605,-9.14868,38.76035,-9.1491,38.76024,-9.14926,38.7602,-9.14931,38.76013,-9.1494,38.76006,-9.14946,38.75999,-9.14952,38.75988,-9.14958,38.75974,-9.14964,38.75882,-9.14996,38.75861,-9.15004,38.75847,-9.15004,38.7583,-9.15002,38.75803,-9.14989],
  },
  'JAC-2': {
    stops: [[38.74993,-9.14721,'Rua Afonso Lopes Vieira'],[38.75367,-9.15041,'Campo Grande'],[38.75588,-9.14865,'Avenida do Brasil'],[38.75803,-9.14989,'Rua das Murtas']],
    route: [38.74993,-9.14721,38.74973,-9.1471,38.74971,-9.14715,38.74958,-9.14754,38.74943,-9.14802,38.74952,-9.14818,38.7496,-9.14825,38.74976,-9.14831,38.74994,-9.14841,38.75091,-9.14893,38.75114,-9.14905,38.75124,-9.14907,38.75132,-9.14911,38.7514,-9.14914,38.75155,-9.14923,38.75196,-9.14944,38.7522,-9.14957,38.75229,-9.14962,38.75273,-9.14987,38.75367,-9.15041,38.75409,-9.15065,38.75447,-9.15087,38.75483,-9.15107,38.75494,-9.15113,38.75497,-9.15101,38.75501,-9.15087,38.75516,-9.15059,38.75519,-9.15052,38.75521,-9.15046,38.75546,-9.14968,38.75571,-9.14891,38.75577,-9.14871,38.75588,-9.14865,38.75604,-9.14874,38.75635,-9.14891,38.75654,-9.14912,38.75723,-9.14948,38.75765,-9.1497,38.75777,-9.14976,38.75803,-9.14989],
  },
};
export const SCHOOLS = { AZU: { name: 'EB Azulejo', pupils: 212 }, JAC: { name: 'EB Jacarandá', pupils: 164 } };
const PLACES = ['sidewalk', 'square', 'sidewalk', 'park', 'sidewalk'];
const metres = ([a, b], [c, d]) => 6371000 * Math.hypot(((d - b) * Math.PI / 180) * Math.cos((a + c) * Math.PI / 360), (c - a) * Math.PI / 180);
const pairs = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i], flat[2 * i + 1]]);
const hhmm = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

// Planned times follow the distance along the route, at 10 km/h, with a minute at each stop.
function line(d, code, start, weekdays) {
  const route = pairs(ROUTES[code].route);
  const along = [0];
  for (let i = 1; i < route.length; i++) along.push(along[i - 1] + metres(route[i - 1], route[i]));
  const at = (p) => along[route.reduce((best, v, i) => (metres(v, p) < metres(route[best], p) ? i : best), 0)];
  const school = SCHOOLS[code.slice(0, 3)];
  const seen = new Map();
  const stops = ROUTES[code].stops.map(([lat, lon, street], i, all) => {
    const last = i === all.length - 1;
    const n = (seen.get(street) ?? 0) + 1;
    seen.set(street, n);
    return { id: `${code.slice(0, 2)}-${code.at(-1)}${i + 1}`, name: last ? school.name : `${street}${n > 1 ? ` (${n})` : ''}`, point: [lat, lon],
      planned: hhmm(start + Math.round((at([lat, lon]) / 1000) * 6) + i), expected: last ? null : d.int(1, 4),
      place: last ? 'school_gate' : PLACES[i % PLACES.length], crossing: i % 3 === 1 ? 'yes' : 'no' };
  });
  return { code, school: school.name, pupils: school.pupils, direction: 'to_school', weekdays, start: '09:00', route, stops };
}

export function demoLines() {
  const d = dice(26997);
  const azu1 = line(d, 'AZU-1', 8 * 60 + 20, ['mon', 'tue', 'wed', 'thu', 'fri']);
  // The way home on Fridays: the same stops the other way round, from the school.
  const home = { ...azu1, code: 'AZU-1R', outbound: 'AZU-1', direction: 'from_school', weekdays: ['fri'], start: null, end: '17:30', route: [...azu1.route].reverse(),
    stops: [...azu1.stops].reverse().map((s, i) => ({ ...s, planned: hhmm(17 * 60 + 35 + 3 * i), expected: i ? 2 : null })) };
  return [azu1, line(d, 'AZU-2', 8 * 60 + 22, ['tue', 'thu']), home, line(d, 'JAC-1', 8 * 60 + 25, ['wed', 'fri']), line(d, 'JAC-2', 8 * 60 + 30, ['mon', 'wed', 'fri'])];
}

/* ---------- dates ---------- */
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const WD = ['mon', 'tue', 'wed', 'thu', 'fri'];
const weekdayOf = (date) => WD[(new Date(date).getUTCDay() + 6) % 7];
const weekend = (ms) => [0, 6].includes(new Date(ms).getUTCDay());
// Ten school weeks: from a Monday to the last weekday before today.
export function term(now) {
  let last = Math.floor(now / DAY) * DAY - DAY;
  while (weekend(last)) last -= DAY;
  const first = last - ((new Date(last).getUTCDay() + 6) % 7) * DAY - (WEEKS - 1) * 7 * DAY;
  const days = [];
  for (let t = first; t <= last; t += DAY) if (!weekend(t)) days.push(isoDay(t));
  return { first: isoDay(first), last: isoDay(last), days };
}
// Lisbon's clock, as the phone gives it: one hour ahead from the last Sunday of March to the last Sunday of October.
function summer(date) {
  const year = Number(date.slice(0, 4));
  const lastSunday = (month) => { const end = Date.UTC(year, month + 1, 0); return isoDay(end - new Date(end).getUTCDay() * DAY); };
  return date >= lastSunday(2) && date < lastSunday(9) ? 1 : 0;
}
const clock = (time, plus = 0) => {
  const s = Number(time.slice(0, 2)) * 3600 + Number(time.slice(3, 5)) * 60 + plus;
  return [s / 3600, (s / 60) % 60, s % 60].map((x) => String(Math.floor(x)).padStart(2, '0')).join(':');
};
const stamp = (date, time, plus) => `${date}T${clock(time, plus)}.000+0${summer(date)}:00`;
const sent = (date, time, plus) => `${date}T${clock(time, plus - summer(date) * 3600)}`; // Kobo's _submission_time, in UTC
const geo = ([lat, lon], accuracy) => `${lat} ${lon} 0 ${accuracy}`;

/* ---------- trips ---------- */
// What happens on given days, by week of the term (from 0) and weekday (from 0, Monday): "2|0" is the third Monday.
const CANCEL = { '2|0': 'holiday', '3|2': 'weather', '6|2|AZU-1': 'no_staff', '7|3|AZU-1': 'weather', '7|3|AZU-2': 'weather' };
const MISSING = new Set(['4|4|AZU-1', '7|2|JAC-1']);
const RAIN = new Set(['3|3', '7|4']);
const ONE_LEADER = new Set(['2|3', '8|3']);
const NOTES = {
  fall: tx`Escorregou na passadeira molhada; joelho esfolado.`,
  car: tx`Carro saiu de um estacionamento sem olhar.`,
  chain: tx`Corrente saltou; 4 minutos parados.`,
  phoned: tx`Avisou à saída; os pais confirmaram por telefone.`,
};

export function demoTrips(lines, now) {
  const d = dice(1997);
  const { first, days } = term(now);
  const week = (date) => Math.floor((Date.parse(date) - Date.parse(first)) / (7 * DAY));
  // Children enrolled at each stop of the lines to school: each starts in some week and rides most days after.
  const kids = lines.filter((l) => l.direction === 'to_school').flatMap((l) => l.stops.filter((s) => s.expected).flatMap((s) => Array.from({ length: s.expected },
    (_, i) => ({ line: l.code, stop: s.id, girl: d.next() < 0.47, joins: Math.floor(d.next() * d.next() * 8), seen: false, home: i < 2 }))));
  const out = [];
  let id = 52000;
  const fresh = () => { id += 1; return { _id: id, _uuid: `demo-${id}` }; };
  for (const date of days) {
    const key = `${week(date)}|${WD.indexOf(weekdayOf(date))}`;
    for (const l of lines) {
      if (!l.weekdays.includes(weekdayOf(date)) || MISSING.has(`${key}|${l.code}`)) continue;
      const is = (k) => k === `${key}|${l.code}`;
      const base = { ...fresh(), bb_contract: '1', source: 'kobocollect', 'setup/line': l.code, 'setup/trip_date': date, direction: l.direction, n_stops: String(l.stops.length) };
      const cancel = CANCEL[key] ?? CANCEL[`${key}|${l.code}`];
      if (cancel) {
        out.push({ ...base, 'setup/status': 'cancelled', 'setup/cancel_reason': cancel, start: stamp(date, l.stops[0].planned, -1800), end: stamp(date, l.stops[0].planned, -1740),
          _submission_time: sent(date, l.stops[0].planned, -1700) });
        continue;
      }
      const toSchool = l.direction === 'to_school';
      const riders = kids.filter((k) => k.line === (l.outbound ?? l.code) && week(date) >= k.joins && d.next() < (RAIN.has(key) ? 0.6 : 0.86) && (toSchool || k.home));
      const changes = [];
      if (toSchool) for (const k of riders.filter((x) => !x.seen)) { k.seen = true; changes.push({ what: 'first_time', stop: k.stop }); }
      let delay = d.int(-90, 59);
      const stops = l.stops.map((s, i) => {
        const role = i === 0 ? 'origin' : i === l.stops.length - 1 ? 'terminal' : 'stop';
        if (i) delay += d.int(-35, 74);
        const boarding = toSchool ? role !== 'terminal' : role === 'origin';
        const all = boarding !== toSchool; // the school end of the trip counts every child
        const who = all ? riders : riders.filter((k) => k.stop === s.id);
        const way = boarding ? 'on' : 'off';
        return { 'stops/order': String(i + 1), 'stops/stop_id': s.id, 'stops/stop_name': s.name, 'stops/planned': s.planned, 'stops/role': role,
          'stops/expected': s.expected === null ? '' : String(s.expected), [`stops/girls_${way}`]: String(who.filter((k) => k.girl).length),
          [`stops/boys_${way}`]: String(who.filter((k) => !k.girl).length), 'stops/on_n': boarding ? String(who.length) : '0', 'stops/off_n': boarding ? '0' : String(who.length),
          'stops/time': who.length ? stamp(date, s.planned, delay) : '' };
      });
      const off = (row, sex, by) => { row[`stops/${sex}_off`] = String(Number(row[`stops/${sex}_off`] ?? 0) + by); row['stops/off_n'] = String(Number(row['stops/off_n']) + by); };
      if (is('8|2|AZU-1')) off(stops.at(-1), Number(stops.at(-1)['stops/boys_off']) ? 'boys' : 'girls', -1); // a count that does not add up
      const incidents = [];
      // On the way home, a child gets off two stops early: once agreed with the parents, once not.
      if (l.code === 'AZU-1R' && (key === '5|4' || key === '8|4')) {
        const [from, to] = [stops[4], stops[2]];
        const sex = Number(from['stops/girls_off']) ? 'girls' : 'boys';
        if (Number(from[`stops/${sex}_off`])) {
          off(from, sex, -1);
          off(to, sex, 1);
          to['stops/time'] ||= stamp(date, l.stops[2].planned, delay);
          const agreed = key === '5|4';
          changes.push({ what: 'off_other_stop', stop: l.stops[2].id, agreed: agreed ? 'yes' : 'no', reason: agreed ? 'family' : '' });
          if (!agreed) incidents.push({ kind: 'unagreed_stop', severity: 'none', at: 0.5, note: NOTES.phoned });
        }
      }
      if (is('5|2|AZU-1')) incidents.push({ kind: 'fall', severity: 'minor', at: 0.45, note: NOTES.fall });
      if (is('6|4|JAC-1')) incidents.push({ kind: 'car_conflict', severity: 'none', at: 0.3, note: NOTES.car });
      if (is('8|1|AZU-1')) incidents.push({ kind: 'mechanical', severity: 'none', at: 0.7, note: NOTES.chain });
      const total = (n) => String(stops.reduce((t, s) => t + Number(s[`stops/${n}`]), 0));
      const r = d.next();
      const end = l.stops.at(-1).planned;
      const sub = { ...base, 'setup/status': 'done', start: stamp(date, l.stops[0].planned, -300), end: stamp(date, end, delay + 240), _submission_time: sent(date, end, delay + 300),
        stops, total_on: total('on_n'), total_off: total('off_n'), 'wrapup/leaders': ONE_LEADER.has(key) ? '1' : '2', 'wrapup/adults': String(Math.floor(d.next() * 2.4)),
        'wrapup/weather': RAIN.has(key) ? 'rain' : r < 0.5 ? 'sunny' : r < 0.8 ? 'cloudy' : r < 0.92 ? 'wind' : 'cold',
        'wrapup/has_changes': changes.length ? 'yes' : 'no', 'wrapup/has_incidents': incidents.length ? 'yes' : 'no' };
      if (changes.length) {
        const grouped = new Map();
        for (const c of changes) { const k = `${c.what}|${c.stop}|${c.agreed ?? ''}`; grouped.set(k, { ...c, count: (grouped.get(k)?.count ?? 0) + 1 }); }
        sub.changes = [...grouped.values()].map((c) => ({ 'changes/what': c.what, 'changes/stop': `${l.code}-${l.stops.findIndex((s) => s.id === c.stop) + 1}`,
          'changes/count': String(c.count), ...(c.agreed && { 'changes/agreed': c.agreed }), ...(c.reason && { 'changes/reason': c.reason }) }));
      }
      if (incidents.length) {
        sub.incidents = incidents.map((x) => ({ 'incidents/kind': x.kind, 'incidents/severity': x.severity,
          'incidents/point': geo(l.route[Math.floor(l.route.length * x.at)], 8), 'incidents/note': x.note }));
      }
      out.push(sub);
      if (is('7|4|JAC-1')) out.push({ ...sub, ...fresh(), _submission_time: sent(date, '10:02', 0) }); // sent twice
    }
  }
  return out;
}

/* ---------- what Kobo would return ---------- */
// The lines were set up on the Tuesday before the first week.
function lineSubmissions(lines, now) {
  const { first } = term(now);
  const date = isoDay(Date.parse(first) - 6 * DAY);
  return lines.map((l, i) => ({ _id: 51001 + i, _uuid: `demo-${51001 + i}`, _submission_time: sent(date, '18:00', i * 60), start: stamp(date, '17:30', i * 60),
    end: stamp(date, '17:50', i * 60), bb_contract: '1', line_code: l.code, direction: l.direction, ...(l.outbound && { outbound_line: l.outbound }), school: l.school,
    school_pupils: String(l.pupils), ...(l.start ? { school_start: `${l.start}:00.000+01:00` } : { school_end: `${l.end}:00.000+01:00` }), weekdays: l.weekdays.join(' '),
    status: 'active', valid_from: first, route: l.route.map((p) => geo(p, 0)).join(';'),
    stops: l.stops.map((s, n) => ({ 'stops/order': String(n + 1), 'stops/stop_id': s.id, 'stops/stop_name': s.name, 'stops/point': geo(s.point, 5),
      'stops/planned': `${s.planned}:00.000+01:00`, 'stops/place': s.place, 'stops/crossing': s.crossing })) }));
}

const asset = (uid, name, survey, lists, subs) => ({ subs, asset: { uid, name: `${PROJECT} - ${name}`, asset_type: 'survey', deployment_status: 'deployed',
  has_deployment: true, version_id: 'v1', deployment__submission_count: subs.length, deployment__last_submission_time: `${subs.map((s) => s._submission_time).sort().at(-1)}Z`,
  content: { survey, choices: choicesOf(lists) } } });

export function demoSurveys(now = Date.now()) {
  const lines = demoLines();
  return [asset(LINES_UID, tx`Linhas`, LINE_FORM, ['direction', 'yes_no', 'weekdays', 'line_status', 'place'], lineSubmissions(lines, now)),
    asset(TRIPS_UID, tx`Viagens`, TRIP_FORM, ['yes_no', 'trip_status', 'cancel_reason', 'weather', 'change_kind', 'other_reason', 'incident_kind', 'severity'], demoTrips(lines, now))];
}

// Earlier syncs, in the evenings of the two school days before the last one: the newest trips arrive when the demo opens.
export function demoHistory(surveys, now = Date.now()) {
  return term(now).days.slice(-3, -1).flatMap((date) => {
    const syncedAt = `${date}T20:00:00.000Z`;
    return surveys.map(({ asset: a, subs }) => ({ asset: a, syncedAt, pulled: subs.filter((s) => `${s._submission_time}Z` < syncedAt) }));
  });
}

/* ---------- the visit (demo.js, see SCENARIO in demo-data.js) ---------- */
export const SCENARIO = {
  surveys: demoSurveys,
  history: demoHistory,
  open: TRIPS_UID,
  ready: '#bbOverviewBody > *',
  stations: ['Rua Reinaldo Ferreira', 'Avenida da Igreja', 'Avenida de Roma', 'Campo Grande'],
  stops: [
    { view: 'project', title: tx`O contexto: de bicicleta para a escola`,
      text: tx`Num comboio de bicicletas, um grupo de crianças pedala para a escola com adultos a acompanhar, por um percurso fixo, com paragens e horas certas, como um autocarro. Em Alvalade, duas escolas inventadas para esta demonstração têm quatro linhas para a escola e uma de regresso a casa. A coordenação quer saber quantas crianças vão, de onde vêm, se o comboio é seguro e o que muda ao longo do período.` },
    { view: 'project', title: tx`Primeiro, na rua: o formulário do maquinista`,
      text: tx`Em cada viagem, um adulto, o maquinista, regista no KoboCollect quantas raparigas e rapazes entram e saem em cada paragem. As paragens e as horas vêm do formulário das linhas, por isso o da viagem só pede números e preenche-se em segundos, com o comboio parado. No fim, diz quantos adultos pedalaram, o tempo que fez e o que correu de outra maneira.` },
    { view: 'project', at: '#bbOverviewBody', title: tx`O período num relance`,
      text: tx`Viagens feitas face às previstas, viagens de crianças, quilómetros pedalados e crianças por adulto. Os principais resultados escrevem-se sozinhos, por regras fixas e sem IA.` },
    { view: 'project', at: '#bbMapCanvas', title: tx`Linhas que levam à escola`,
      text: tx`Cada linha segue o seu percurso pelas ruas do bairro e junta as paragens até à escola, o círculo escuro. As coordenadas nunca saem do navegador.` },
    { view: 'project', at: '#bbLinesBody', title: tx`Onde o comboio enche`,
      text: tx`O perfil de carga mostra quantas crianças vão a bordo à saída de cada paragem. A adesão compara as crianças inscritas com os alunos da escola.` },
    { view: 'project', at: '#bbStopsBody', title: tx`Paragem a paragem`,
      text: tx`Quem entra em cada paragem, quanto falta até à escola e se há uma rua para atravessar sem semáforos. As paragens pouco usadas saltam à vista.` },
    { view: 'project', at: '#bbTripsBody', title: tx`Cada dia conta`,
      text: tx`O calendário mostra as viagens feitas, as canceladas e os dias sem registo. A pontualidade vem da hora do telemóvel ao contar a chegada à escola.` },
    { view: 'project', at: '#bbSafetyBody', title: tx`Seguro e combinado`,
      text: tx`Crianças por adulto no troço mais cheio, ocorrências e crianças que saíram fora da sua paragem, com ou sem acordo dos pais.` },
    { view: 'project', at: '#bbImpactBody', title: tx`O que o comboio dá`,
      text: tx`Quilómetros pedalados, horas de atividade física, raparigas e crianças que vieram pela primeira vez. Carros evitados e CO₂ pedem um inquérito às famílias, que pode juntar-se ao mesmo projeto.` },
    { view: 'project', at: '#bbCheckBody', title: tx`Antes de usar os números`,
      text: tx`Contagens que não batem certo, dias sem registo e viagens enviadas duas vezes: a página assinala tudo, mas nunca altera nem apaga uma viagem.` },
    { view: 'project', at: '#bbPdf', title: tx`Leva tudo contigo`, last: true,
      text: tx`Relatório em PDF com todas as secções e o mapa, com um clique. Agora é contigo: mexe em tudo, aqui não estragas nada.` },
  ],
};
