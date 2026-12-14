// Figures of a school bike bus project. Pure: no DOM, no network. The forms are the line and trip forms of the bici
// repository (kind.js): a line runs one way, its stops in travel order with the school among them (last on the way to
// school, first on the way home); a trip is one submission, one entry of the repeat `stops` per stop of its line.
// Children are counted, never named: a child trip is one child on one trip. Times are read from the text the phone
// sent, its own clock, never converted to the zone of the browser. Coordinates stay in the browser.
import { isLineForm, isTripForm } from './kind.js';

export const BIKEBUS = {
  offRoute: 75, // metres: a stop further than this from its line's route is pointed out, and so is a route that ends further from the school
  ratio: 4,     // children per adult: the rule of the bike buses
  crowded: 6,   // children per adult: above this, the trip is far over the rule
  late: 5,      // minutes after the planned time at school that still count as on time
};

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const num = (v) => { const n = Number(v); return v === '' || v === null || v === undefined || !Number.isFinite(n) ? null : n; };
const count = (v) => Math.max(0, num(v) ?? 0);
const text = (v) => (v === undefined || v === null ? '' : String(v).trim());
const dayOf = (v) => (/^\d{4}-\d{2}-\d{2}/.test(text(v)) ? text(v).slice(0, 10) : null);
// Minutes since midnight on the phone's clock, from "2026-12-01T08:30:00.000+00:00", "08:30:00.000+01:00" or "08:30".
export const clockOf = (v) => {
  const m = /(?:^|T)(\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?/.exec(text(v));
  return m ? Number(m[1]) * 60 + Number(m[2]) + Number(m[3] ?? 0) / 60 : null;
};
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const weekdayOf = (day) => WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
const mondayOf = (day) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

/* ---------- geometry: [lat, lon] in degrees, distances in metres ---------- */
// "lat lon altitude accuracy", as in a geopoint answer; a geotrace joins points with ";".
export function pointOf(v) {
  const [lat, lon] = text(v).split(/\s+/).map(Number);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon) ? [lat, lon] : null;
}
export const traceOf = (v) => text(v).split(';').map(pointOf).filter(Boolean);
const R = 6371000;
export function metres([a, b], [c, d]) {
  const x = ((d - b) * Math.PI) / 180 * Math.cos(((a + c) / 2) * Math.PI / 180);
  return R * Math.hypot(x, ((c - a) * Math.PI) / 180);
}
// Where p falls on the route: metres from the start of the route to the nearest point of the route, and how far p is from it.
export function along(route, p) {
  let best = { at: 0, off: route.length ? metres(route[0], p) : Infinity };
  let run = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const [a, b] = [route[i], route[i + 1]];
    const k = Math.cos((a[0] * Math.PI) / 180); // flat within a few kilometres
    const [dx, dy, px, py] = [(b[1] - a[1]) * k, b[0] - a[0], (p[1] - a[1]) * k, p[0] - a[0]];
    const t = dx || dy ? Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy))) : 0;
    const seg = metres(a, b);
    const off = metres(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    if (off < best.off) best = { at: run + t * seg, off };
    run += seg;
  }
  return best;
}
const lengthOf = (route) => route.slice(1).reduce((t, p, i) => t + metres(route[i], p), 0);

/* ---------- lines ---------- */
function readLine(sub) {
  const toSchool = text(sub.direction) !== 'from_school';
  const route = traceOf(sub.route);
  const stops = (Array.isArray(sub.stops) ? sub.stops : []).map((s, i) => ({
    order: i + 1, id: text(s['stops/stop_id']), name: text(s['stops/stop_name']) || text(s['stops/stop_id']), point: pointOf(s['stops/point']),
    planned: clockOf(s['stops/planned']), place: text(s['stops/place']), crossing: text(s['stops/crossing']) === 'yes',
  }));
  const length = lengthOf(route);
  for (const s of stops) {
    const where = route.length > 1 && s.point ? along(route, s.point) : null;
    s.off = where ? where.off : null;
    s.km = where ? (toSchool ? length - where.at : where.at) / 1000 : null;
  }
  const school = toSchool ? stops.at(-1) : stops[0];
  if (school) school.school = true;
  return { code: text(sub.line_code), toSchool, outbound: text(sub.outbound_line), school: text(sub.school), pupils: num(sub.school_pupils),
    classes: clockOf(toSchool ? sub.school_start : sub.school_end), weekdays: text(sub.weekdays).split(/\s+/).filter(Boolean), status: text(sub.status) || 'active',
    from: dayOf(sub.valid_from), route, km: length / 1000, stops, sent: text(sub._submission_time) };
}

// The newest submission of each line code is its current version; older ones stay as its history.
function currentLines(subs) {
  const byCode = new Map();
  for (const sub of subs) {
    const line = readLine(sub);
    if (!line.code) continue;
    byCode.set(line.code, [...(byCode.get(line.code) ?? []), line]);
  }
  return [...byCode.values()].map((versions) => {
    const sorted = versions.toSorted((a, b) => `${a.from ?? ''}|${a.sent}`.localeCompare(`${b.from ?? ''}|${b.sent}`));
    return { ...sorted.at(-1), versions: sorted.length };
  }).sort((a, b) => a.code.localeCompare(b.code));
}

// What makes the map of a line wrong: no route, stops without a place or far from the route, a route that does not reach the school.
function lineChecks(line) {
  const out = [];
  if (line.route.length < 2) out.push({ kind: 'no_route', line });
  else {
    for (const s of line.stops) {
      if (!s.point) out.push({ kind: 'no_point', line, stop: s });
      else if (s.off > BIKEBUS.offRoute && !s.school) out.push({ kind: 'off_route', line, stop: s, metres: s.off }); // the school: below
    }
    const school = line.stops.find((s) => s.school);
    const end = line.toSchool ? line.route.at(-1) : line.route[0];
    if (school?.point && metres(end, school.point) > BIKEBUS.offRoute) out.push({ kind: 'route_not_at_school', line, stop: school, metres: metres(end, school.point) });
  }
  return out;
}

/* ---------- trips ---------- */
function readTrip(sub, lines) {
  const code = text(sub['setup/line']);
  const line = lines.find((l) => l.code === code) ?? null;
  const toSchool = line ? line.toSchool : text(sub.direction) !== 'from_school';
  const stops = (Array.isArray(sub.stops) ? sub.stops : []).map((s, i) => {
    const id = text(s['stops/stop_id']);
    const ofLine = line?.stops.find((x) => x.id === id) ?? line?.stops[i] ?? null;
    const girlsOn = count(s['stops/girls_on']), boysOn = count(s['stops/boys_on']), girlsOff = count(s['stops/girls_off']), boysOff = count(s['stops/boys_off']);
    return { id, name: ofLine?.name || text(s['stops/stop_name']) || id, role: text(s['stops/role']), expected: num(s['stops/expected']), km: ofLine?.km ?? null,
      girlsOn, on: girlsOn + boysOn, girlsOff, off: girlsOff + boysOff, time: clockOf(s['stops/time']), planned: clockOf(s['stops/planned']) ?? ofLine?.planned ?? null };
  });
  const done = text(sub['setup/status']) !== 'cancelled';
  const on = stops.reduce((t, s) => t + s.on, 0);
  const off = stops.reduce((t, s) => t + s.off, 0);
  let board = 0, peak = 0, km = 0, minutes = 0;
  const first = stops[0], last = stops.at(-1);
  const when = (s) => s?.time ?? s?.planned ?? null;
  for (const s of stops) {
    board += s.on - s.off;
    peak = Math.max(peak, board + s.off); // the stretch that arrives at the stop
    const riders = toSchool ? s.on : s.off;
    if (riders && s.km !== null) km += riders * s.km;
    const span = toSchool ? when(last) - when(s) : when(s) - when(first);
    if (riders && Number.isFinite(span) && span >= 0) minutes += riders * span;
  }
  const adults = count(sub['wrapup/leaders']) + count(sub['wrapup/adults']);
  const arrival = toSchool ? last?.time ?? null : null;
  return {
    uid: sub._id, code, line, toSchool, date: dayOf(sub['setup/trip_date']) ?? dayOf(sub.start), done, reason: text(sub['setup/cancel_reason']) || null,
    sent: text(sub._submission_time), stops, children: on, girls: stops.reduce((t, s) => t + s.girlsOn, 0), arrived: off, mismatch: done && on !== off,
    peak, adults, ratio: done && adults ? peak / adults : null, km, minutes, weather: text(sub['wrapup/weather']) || null,
    late: arrival !== null && last.planned !== null ? arrival - last.planned : null,
    early: arrival !== null && line?.classes != null ? line.classes - arrival : null,
    changes: (Array.isArray(sub.changes) ? sub.changes : []).map((c) => ({ what: text(c['changes/what']), stop: text(c['changes/stop']), count: count(c['changes/count']) || 1,
      agreed: text(c['changes/agreed']) || null, reason: text(c['changes/reason']) })),
    incidents: (Array.isArray(sub.incidents) ? sub.incidents : []).map((x) => ({ kind: text(x['incidents/kind']), severity: text(x['incidents/severity']), point: pointOf(x['incidents/point']), note: text(x['incidents/note']) })),
  };
}

// The stop that a change names: "<line>-<order>", the key of the form's stops.csv.
export function changeStop(trip, key) {
  const order = Number(String(key).split('-').at(-1));
  return trip.line?.stops[order - 1] ?? trip.stops[order - 1] ?? null;
}

/* ---------- the project ---------- */
// surveys: [{ uid, title, form, subs }], forms as parseForm returns them. Other surveys of the project are left out.
export function bikeBusFigures(surveys) {
  const lines = currentLines(surveys.filter((s) => isLineForm(s.form)).flatMap((s) => s.subs));
  const sentTrips = surveys.filter((s) => isTripForm(s.form)).flatMap((s) => s.subs).map((sub) => readTrip(sub, lines)).filter((t) => t.code && t.date);
  // The same line and day sent twice: the newest counts, the others are pointed out.
  const byKey = new Map();
  for (const t of sentTrips) byKey.set(`${t.code}|${t.date}`, [...(byKey.get(`${t.code}|${t.date}`) ?? []), t]);
  const duplicates = [];
  const trips = [...byKey.values()].map((group) => {
    const sorted = group.toSorted((a, b) => a.sent.localeCompare(b.sent));
    if (sorted.length > 1) duplicates.push({ trip: sorted.at(-1), copies: sorted.length });
    return sorted.at(-1);
  }).sort((a, b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code));
  const done = trips.filter((t) => t.done);
  const first = trips[0]?.date ?? null;
  const last = trips.at(-1)?.date ?? null;

  // Children enrolled at each stop: as the latest trip of the line carried them (the form's stops.csv).
  for (const line of lines) {
    const latest = done.filter((t) => t.line === line).at(-1);
    for (const s of line.stops) s.expected = s.school ? null : latest?.stops.find((x) => x.id === s.id)?.expected ?? null;
    line.enrolled = line.stops.reduce((t, s) => t + (s.expected ?? 0), 0);
  }

  // Each day a line was due to run, from the first trip recorded in the project to the last.
  const planned = [];
  if (first) {
    for (let d = first; d <= last; d = addDays(d, 1)) {
      for (const line of lines) {
        if (line.status !== 'active' || !line.weekdays.includes(weekdayOf(d)) || (line.from && d < line.from)) continue;
        planned.push({ line, date: d, trip: trips.find((t) => t.line === line && t.date === d) ?? null });
      }
    }
  }
  const missing = planned.filter((p) => !p.trip);
  const extra = trips.filter((t) => !planned.some((p) => p.trip === t)); // on a day the line was not due, or of a line the project does not have

  const weeks = [];
  if (first) {
    for (let m = mondayOf(first); m <= last; m = addDays(m, 7)) {
      const ts = done.filter((t) => t.date >= m && t.date < addDays(m, 7));
      weeks.push({ monday: m, trips: ts, children: ts.reduce((n, t) => n + t.children, 0), km: ts.reduce((n, t) => n + t.km, 0),
        firstRides: ts.flatMap((t) => t.changes).filter((c) => c.what === 'first_time').reduce((n, c) => n + c.count, 0) });
    }
  }

  const perLine = lines.map((line) => {
    const own = trips.filter((t) => t.line === line);
    const ran = own.filter((t) => t.done);
    const n = ran.length || 1;
    let board = 0;
    const profile = line.stops.map((s) => {
      const on = ran.reduce((t, trip) => t + (trip.stops.find((x) => x.id === s.id)?.on ?? 0), 0) / n;
      const off = ran.reduce((t, trip) => t + (trip.stops.find((x) => x.id === s.id)?.off ?? 0), 0) / n;
      board += on - off;
      return { stop: s, on, off, board: Math.max(0, board) };
    });
    return { line, planned: planned.filter((p) => p.line === line).length, done: ran.length, cancelled: own.filter((t) => !t.done).length,
      children: ran.reduce((t, x) => t + x.children, 0), perTrip: ran.length ? ran.reduce((t, x) => t + x.children, 0) / ran.length : null, profile };
  });

  const childTrips = done.reduce((t, x) => t + x.children, 0);
  const withRatio = done.filter((t) => t.ratio !== null);
  const changes = done.flatMap((t) => t.changes.map((c) => ({ ...c, trip: t, place: changeStop(t, c.stop) })));
  return {
    lines, trips, done, planned, missing, extra, duplicates, weeks, perLine, first, last,
    schools: [...new Set(lines.map((l) => l.school).filter(Boolean))],
    childTrips, girls: done.reduce((t, x) => t + x.girls, 0), km: done.reduce((t, x) => t + x.km, 0), minutes: done.reduce((t, x) => t + x.minutes, 0),
    ratio: withRatio.length ? withRatio.reduce((t, x) => t + x.ratio, 0) / withRatio.length : null, withRatio,
    worst: withRatio.reduce((w, t) => (!w || t.ratio > w.ratio ? t : w), null),
    adults: withRatio.length ? withRatio.reduce((t, x) => t + x.adults, 0) / withRatio.length : null,
    incidents: done.flatMap((t) => t.incidents.map((x) => ({ ...x, trip: t }))),
    changes, firstRides: changes.filter((c) => c.what === 'first_time').reduce((t, c) => t + c.count, 0),
    mapChecks: lines.flatMap(lineChecks),
  };
}
