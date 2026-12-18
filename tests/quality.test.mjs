// Quality checks against a fictional fixture of 14 interviews, with one case for each check and one
// look-alike that must not be flagged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseForm } from '../site/js/form.js';
import { qualityChecks } from '../site/js/quality.js';

const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const asset = load('quality-form.json');
const form = parseForm(asset);
const subs = load('quality-submissions.json');
const run = (s = subs, f = form, edited = []) => {
  const r = qualityChecks(s, f, edited);
  return { ...r, by: Object.fromEntries(r.checks.map((c) => [c.key, c])) };
};
const ids = (check) => check.hits.map((h) => h.id);

test('duplicates: same place within 10 minutes, not hours later', () => {
  const { duplicates } = run().by;
  assert.deepEqual(duplicates.hits, [{ id: 601, twins: [602] }, { id: 602, twins: [601] }]); // 603: same place, 3 hours later
});

test('duplicates: without an interview start, arrival times are compared', () => {
  const f = { ...form, meta: {} };
  assert.deepEqual(ids(run(subs, f).by.duplicates), [601, 602, 603]); // all three arrived together
});

test('short interviews: under a quarter of the median, refusals left out', () => {
  const { short } = run().by;
  assert.equal(short.median, 30);
  assert.deepEqual(short.hits, [{ id: 604, minutes: 5 }]); // 605 refused after 2 minutes
  assert.equal(run(subs.slice(0, 2)).by.short.ran, false);
});

test('required: only questions asked of everyone, and not one newer than the data', () => {
  assert.deepEqual(run().by.required.hits, [{ id: 611, questions: ['Village'] }]);
});

test('outliers: typing errors stand out, ages and small counts do not', () => {
  const { outliers } = run().by;
  assert.deepEqual(ids(outliers), [607]); // 608 has an age of 99 and 9 rooms
  assert.deepEqual(outliers.hits[0].values.map((v) => [v.label, v.value]), [['Household size', 40]]);
  assert.equal(run(subs.slice(0, 9)).by.outliers.ran, false);
});

test('missing coordinates and unspecified "other"', () => {
  const { gps, other } = run().by;
  assert.deepEqual(ids(gps), [606]);
  assert.deepEqual(other.hits, [{ id: 609, questions: ['Main source of water'] }]); // 610 says which
});

test('each submission counts once, and an edited one is not a problem', () => {
  const r = run(subs, form, [612]);
  assert.equal(r.total, 14);
  assert.equal(r.flagged, 7); // 601, 602, 604, 606, 607, 609, 611
  assert.deepEqual(ids(r.by.edited), [612]);
});

test('checks the form cannot answer are reported as not run, never as passed', () => {
  const bare = parseForm({ content: { survey: [{ type: 'text', name: 'a', label: 'A' }], choices: [] } });
  const r = qualityChecks([{ _id: 1, a: 'x' }], bare);
  assert.deepEqual(r.checks.filter((c) => c.ran).map((c) => c.key), ['edited']);
  assert.equal(qualityChecks([], form).flagged, 0);
});

// A census whose location and questions are asked only after consent (as in a group shown on consent).
const afterConsent = parseForm({ content: { survey: [
  { type: 'select_one yn', name: 'consent', label: 'Did the respondent agree to take part?', required: true },
  { type: 'text', name: 'village', label: 'Village', required: true, relevant: "${consent} = 'yes'" },
  { type: 'begin_group', name: 'id', label: 'Interview', relevant: "${consent}='yes'" },
  { type: 'geopoint', name: 'gps', label: 'Location of the house' },
  { type: 'select_one yn', name: 'farms', label: 'Does the household farm?', required: true },
  { type: 'begin_group', name: 'farm', label: 'Farming', relevant: "${consent} = 'yes' and ${farms} = 'yes'" },
  { type: 'integer', name: 'plots', label: 'Number of plots', required: true },
  { type: 'end_group' },
  { type: 'end_group' },
], choices: [{ list_name: 'yn', name: 'yes', label: 'Yes' }, { list_name: 'yn', name: 'no', label: 'No' }] } });
const census = [
  { _id: 1, consent: 'yes', 'id/gps': '-15.0 38.1 0 5', village: 'Namaruku', 'id/farms': 'yes', 'id/farm/plots': '2' },
  { _id: 2, consent: 'yes', village: 'Namaruku', 'id/farms': 'no' }, // no location
  { _id: 3, consent: 'no' }, // refused: nothing after consent was asked
  { _id: 4, consent: 'yes', 'id/gps': '-15.1 38.2 0 5', 'id/farms': 'yes' }, // village left blank; plots behind a second condition
];

test('questions behind consent alone are asked in every interview that went ahead', () => {
  assert.equal(afterConsent.logic.get('id/gps').afterConsent, true);
  assert.equal(afterConsent.logic.get('village').afterConsent, true); // written with spaces, still the same condition
  assert.equal(afterConsent.logic.get('id/farm/plots').afterConsent, undefined);
  assert.deepEqual(Object.keys(afterConsent.consent).sort(), ['opens', 'path', 'yes']);
  const { gps, required } = run(census, afterConsent).by;
  assert.equal(gps.ran, true);
  assert.deepEqual(ids(gps), [2]); // 3 refused
  assert.deepEqual(required.hits, [{ id: 4, questions: ['Village'] }]);
});

test('without a consent question, a location in a conditional group is not checked', () => {
  const noConsent = parseForm({ content: { survey: [
    { type: 'select_one yn', name: 'home', label: 'Is anyone at home?' },
    { type: 'begin_group', name: 'id', label: 'Interview', relevant: "${home}='yes'" },
    { type: 'geopoint', name: 'gps', label: 'Location' },
    { type: 'end_group' },
  ], choices: [{ list_name: 'yn', name: 'yes', label: 'Yes' }, { list_name: 'yn', name: 'no', label: 'No' }] } });
  assert.equal(noConsent.consent, null);
  assert.equal(run([{ _id: 1, home: 'no' }], noConsent).by.gps.ran, false);
});

test('form logic: conditions are inherited from groups', () => {
  assert.deepEqual(form.logic.get('village'), { required: true, relevant: '', conditional: false });
  assert.equal(form.logic.get('main/hh_size').conditional, true);
});
