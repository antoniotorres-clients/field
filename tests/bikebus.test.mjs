// School bike bus projects: recognised by the field names of the line and trip forms, and their figures come out
// right. All data is invented: a straight route of about 1.1 km, north to a school.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseForm } from '../site/js/form.js';
import { isCountForm, isLineForm, isTripForm, projectKind } from '../site/js/kind.js';
import { along, bikeBusFigures, BIKEBUS, clockOf, metres, traceOf } from '../site/js/bikebus.js';

const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const lineAsset = load('bikebus-line-form.json');
const tripAsset = load('bikebus-trip-form.json');
const lineForm = parseForm(lineAsset);
const tripForm = parseForm(tripAsset);
const survey = parseForm(load('form.json'));
const count = parseForm(load('count-form.json'));

/* ---------- kind ---------- */
test('the line and trip forms are recognised by their fields, and together make a bike bus project', () => {
  assert.equal(isLineForm(lineForm), true);
  assert.equal(isTripForm(tripForm), true);
  assert.equal(isLineForm(tripForm), false);
  assert.equal(isTripForm(lineForm), false);
  for (const form of [lineForm, tripForm]) assert.equal(isCountForm(form), false);
  assert.equal(projectKind([lineForm, tripForm]), 'comboio');
  assert.equal(projectKind([tripForm, survey, lineForm]), 'comboio', 'a family survey may sit beside them');
  assert.equal(projectKind([lineForm]), 'survey');
  assert.equal(projectKind([tripForm, tripForm]), 'survey');
  assert.equal(projectKind([lineForm, tripForm, count]), 'comboio');
  assert.equal(projectKind([lineForm, null]), 'survey');
});

test('a trip form without one of its fields is a survey', () => {
  for (const path of ['setup/line', 'setup/status', 'stops/stop_id', 'stops/girls_on', 'stops/boys_off']) {
    const asset = structuredClone(tripAsset);
    const stack = [];
    asset.content.survey = asset.content.survey.filter((row) => {
      if (/^begin_(group|repeat)$/.test(row.type)) { stack.push(row.name); return true; }
      if (/^end_(group|repeat)$/.test(row.type)) { stack.pop(); return true; }
      return [...stack, row.name].join('/') !== path;
    });
    const form = parseForm(asset);
    assert.equal(isTripForm(form), false, path);
    assert.equal(projectKind([lineForm, form]), 'survey', path);
  }
});

/* ---------- geometry ---------- */
const LON = -9.14;
const P = (lat, lon = LON) => `${lat} ${lon} 0 5`;
test('distances along a route', () => {
  const route = traceOf(`${P(38.75)};${P(38.76)}`);
  assert.equal(route.length, 2);
  const whole = metres(route[0], route[1]);
  assert.ok(Math.abs(whole - 1112) < 3, String(whole));
  const half = along(route, [38.755, LON]);
  assert.ok(Math.abs(half.at - whole / 2) < 2 && half.off < 1);
  const aside = along(route, [38.755, LON + 0.001]); // about 87 m east
  assert.ok(Math.abs(aside.off - 87) < 3, String(aside.off));
  assert.deepEqual(traceOf('38.75 -9.14 0 0;nonsense;0 0 0 0'), [[38.75, -9.14]]);
  assert.equal(clockOf('2026-10-14T08:36:30.000+01:00'), 8 * 60 + 36.5);
  assert.equal(clockOf('08:20:00.000+01:00'), 500);
  assert.equal(clockOf(''), null);
});

/* ---------- figures ---------- */
const line = (code, more = {}) => ({
  _id: code.length, _submission_time: '2026-09-15T18:00:00', line_code: code, direction: 'to_school', school: 'EB Teste', school_pupils: '100',
  school_start: '09:00:00.000+01:00', weekdays: 'mon wed', status: 'active', valid_from: '2026-09-01', route: `${P(38.75)};${P(38.76)}`,
  stops: [['T-A', 'Largo A', P(38.75), '08:30'], ['T-B', 'Rua B', P(38.755), '08:35'], ['T-ESC', 'EB Teste', P(38.76), '08:40']]
    .map(([id, name, point, planned]) => ({ 'stops/stop_id': id, 'stops/stop_name': name, 'stops/point': point, 'stops/planned': `${planned}:00.000+01:00` })),
  ...more,
});
let id = 100;
// on: [girls, boys] at A and B; off: [girls, boys] at the school.
function trip(date, { on = [[1, 1], [2, 0]], off = [[3, 1]], times = ['08:31', '08:36', '08:42'], status = 'done', leaders = '1', adults = '0', sent = '09:00', more = {} } = {}) {
  const stop = (i, sid, role, counts, inOut) => ({ 'stops/stop_id': sid, 'stops/role': role, 'stops/planned': ['08:30', '08:35', '08:40'][i], 'stops/expected': role === 'terminal' ? '' : String(i + 2),
    [`stops/girls_${inOut}`]: String(counts[0]), [`stops/boys_${inOut}`]: String(counts[1]), 'stops/time': times[i] ? `${date}T${times[i]}:00.000+01:00` : '' });
  return { _id: id++, _submission_time: `${date}T${sent}:00`, 'setup/line': 'T-1', 'setup/trip_date': date, 'setup/status': status, direction: 'to_school',
    ...(status === 'done' ? { stops: [stop(0, 'T-A', 'origin', on[0], 'on'), stop(1, 'T-B', 'stop', on[1], 'on'), stop(2, 'T-ESC', 'terminal', off[0], 'off')],
      'wrapup/leaders': leaders, 'wrapup/adults': adults, 'wrapup/weather': 'sunny' } : { 'setup/cancel_reason': 'weather' }), ...more };
}
const figures = (lines, trips, extra = []) => bikeBusFigures([{ form: lineForm, subs: lines }, { form: tripForm, subs: trips }, ...extra]);

test('a trip: children, girls, kilometres along the route, minutes riding, adults and punctuality', () => {
  const f = figures([line('T-1')], [trip('2026-10-05')]);
  const [t] = f.done;
  assert.equal(t.children, 4);
  assert.equal(t.girls, 3);
  assert.equal(t.arrived, 4);
  assert.equal(t.mismatch, false);
  // 2 children ride 1.112 km from A, 2 ride 0.556 km from B.
  assert.ok(Math.abs(t.km - (2 * 1.112 + 2 * 0.556)) < 0.01, String(t.km));
  // From A at 08:31 and from B at 08:36 to the school at 08:42: 2 × 11 + 2 × 6 minutes.
  assert.equal(Math.round(t.minutes), 34);
  assert.equal(t.peak, 4);
  assert.equal(t.ratio, 4);
  assert.equal(t.late, 2);
  assert.equal(t.early, 18);
  assert.equal(f.childTrips, 4);
  assert.equal(f.mapChecks.length, 0);
  const school = f.lines[0].stops.at(-1);
  assert.equal(school.school, true);
  assert.equal(school.expected, null);
  assert.deepEqual(f.lines[0].stops.slice(0, 2).map((s) => s.expected), [2, 3]);
  assert.equal(f.lines[0].enrolled, 5);
});

test('the days a line was due: done, cancelled, missing, sent twice, or on a day off', () => {
  const trips = [trip('2026-10-05'), trip('2026-10-07', { status: 'cancelled' }), trip('2026-10-14', { on: [[0, 1], [0, 0]], off: [[0, 1]] }),
    trip('2026-10-14', { sent: '10:00' }), trip('2026-10-15')];
  const f = figures([line('T-1')], trips);
  assert.deepEqual(f.planned.map((p) => p.date), ['2026-10-05', '2026-10-07', '2026-10-12', '2026-10-14']); // Mondays and Wednesdays, to the last trip
  assert.deepEqual(f.missing.map((p) => p.date), ['2026-10-12']);
  assert.equal(f.duplicates.length, 1);
  assert.equal(f.duplicates[0].trip.children, 4, 'the newest copy counts');
  assert.deepEqual(f.extra.map((t) => t.date), ['2026-10-15']);
  assert.equal(f.trips.filter((t) => !t.done).length, 1);
  assert.equal(f.done.length, 3);
  const p = f.perLine[0];
  assert.equal(p.planned, 4);
  assert.equal(p.done, 3);
});

test('counts that do not add up, a crowded trip and the newest version of a line', () => {
  const f = figures([line('T-1', { _submission_time: '2026-09-01T10:00:00', school: 'Old name' }), line('T-1')],
    [trip('2026-10-05', { off: [[3, 0]], leaders: '1', adults: '1' }), trip('2026-10-07', { on: [[4, 2], [2, 2]], off: [[6, 4]] })]);
  assert.equal(f.lines.length, 1);
  assert.equal(f.lines[0].school, 'EB Teste');
  assert.equal(f.lines[0].versions, 2);
  assert.equal(f.done[0].mismatch, true);
  assert.equal(f.done[0].ratio, 2);
  assert.equal(f.done[1].ratio, 10);
  assert.equal(f.worst, f.done[1]);
  assert.ok(f.done[1].ratio > BIKEBUS.crowded);
});

test('a line home: kilometres from the school to the stop where each child gets off', () => {
  const home = line('T-1R', { direction: 'from_school', outbound_line: 'T-1', school_start: undefined, school_end: '17:30:00.000+01:00', route: `${P(38.76)};${P(38.75)}`,
    stops: [['T-ESC', 'EB Teste', P(38.76)], ['T-B', 'Rua B', P(38.755)], ['T-A', 'Largo A', P(38.75)]].map(([sid, name, point]) => ({ 'stops/stop_id': sid, 'stops/stop_name': name, 'stops/point': point })) });
  const sub = { _id: 1, _submission_time: '2026-10-05T18:00:00', 'setup/line': 'T-1R', 'setup/trip_date': '2026-10-05', 'setup/status': 'done', 'wrapup/leaders': '2',
    stops: [{ 'stops/stop_id': 'T-ESC', 'stops/role': 'origin', 'stops/girls_on': '2', 'stops/boys_on': '1', 'stops/time': '2026-10-05T17:35:00.000+01:00' },
      { 'stops/stop_id': 'T-B', 'stops/role': 'stop', 'stops/girls_off': '1', 'stops/boys_off': '0', 'stops/time': '2026-10-05T17:41:00.000+01:00' },
      { 'stops/stop_id': 'T-A', 'stops/role': 'terminal', 'stops/girls_off': '1', 'stops/boys_off': '1', 'stops/time': '2026-10-05T17:47:00.000+01:00' }] };
  const f = figures([line('T-1'), home], [sub]);
  const [t] = f.done;
  assert.equal(t.toSchool, false);
  assert.equal(t.children, 3);
  assert.ok(Math.abs(t.km - (0.556 + 2 * 1.112)) < 0.01, String(t.km));
  assert.equal(Math.round(t.minutes), 6 + 2 * 12);
  assert.equal(t.late, null, 'punctuality is for arrivals at school');
  assert.equal(f.lines.find((l) => l.code === 'T-1R').stops[0].school, true);
});

test('changes of stop name their stop; first rides add up', () => {
  const changes = [{ 'changes/what': 'first_time', 'changes/stop': 'T-1-2', 'changes/count': '2' },
    { 'changes/what': 'off_halfway', 'changes/stop': 'T-1-2', 'changes/count': '1', 'changes/agreed': 'no' }];
  const f = figures([line('T-1')], [trip('2026-10-05', { more: { changes } })]);
  assert.equal(f.firstRides, 2);
  assert.deepEqual(f.changes.map((c) => c.place?.name), ['Rua B', 'Rua B']);
  assert.equal(f.changes[1].agreed, 'no');
});

test('maps that do not make sense are pointed out', () => {
  const far = line('T-1', { stops: [...line('T-1').stops.slice(0, 1), { 'stops/stop_id': 'T-B', 'stops/stop_name': 'Rua B', 'stops/point': P(38.755, LON + 0.002) }, line('T-1').stops[2]] });
  assert.deepEqual(figures([far], []).mapChecks.map((c) => [c.kind, c.stop.id]), [['off_route', 'T-B']]);
  const short = line('T-1', { route: `${P(38.75)};${P(38.757)}` }); // stops about 330 m before the school
  assert.deepEqual(figures([short], []).mapChecks.map((c) => c.kind), ['route_not_at_school']);
  assert.deepEqual(figures([line('T-1', { route: '' })], []).mapChecks.map((c) => c.kind), ['no_route']);
  assert.ok(BIKEBUS.offRoute < 175 && BIKEBUS.offRoute > 20);
});

test('other surveys of the project and empty projects', () => {
  const f = bikeBusFigures([{ form: survey, subs: load('submissions.json') }, { form: lineForm, subs: [line('T-1')] }, { form: tripForm, subs: [] }]);
  assert.equal(f.lines.length, 1);
  assert.equal(f.trips.length, 0);
  assert.equal(f.planned.length, 0);
  assert.equal(f.childTrips, 0);
  assert.equal(f.ratio, null);
  assert.deepEqual(f.weeks, []);
});
