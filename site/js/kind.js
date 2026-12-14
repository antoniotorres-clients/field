// What kind of project the page shows: surveys, Field Counter counts or school bike buses. Pure: no DOM, no network.
// A form is recognised by the field names it sends, never by its labels, which change with the language: the Field
// Counter app (field-counter docs, KB-03), and the line and trip forms of school bike buses (bici repository,
// forms/README.md, contract 1). Extra fields are allowed; one missing field makes it a survey, so any doubt keeps the
// page as it is.
const SESSION = ['session_id', 'app_version', 'total_inside', 'total_outside'];
const TAP = ['events/zone', 'events/gender', 'events/age'];
export const BIKEBUS_FORMS = {
  line: ['line_code', 'route', 'stops/stop_id', 'stops/stop_name', 'stops/point'],
  trip: ['setup/line', 'setup/trip_date', 'setup/status', 'stops/stop_id', 'stops/girls_on', 'stops/boys_on', 'stops/girls_off', 'stops/boys_off'],
};
const bikeBusForm = (form, paths) => form?.paths instanceof Set && (form.repeats ?? []).some((r) => r.path === 'stops') && paths.every((p) => form.paths.has(p));

// form: as parseForm returns it.
export function isCountForm(form) {
  const paths = form?.paths;
  if (!(paths instanceof Set)) return false;
  if (!(form.repeats ?? []).some((r) => r.path === 'events')) return false;
  return [...SESSION, ...TAP].every((p) => paths.has(p));
}
export const isLineForm = (form) => bikeBusForm(form, BIKEBUS_FORMS.line);
export const isTripForm = (form) => bikeBusForm(form, BIKEBUS_FORMS.trip);

// forms: one per survey of the project, null when it has no copy in this browser yet. A project is of one kind only:
// 'count' when every survey is a count form; 'comboio' when it has at least one line form and one trip form, other
// surveys allowed (family surveys, hands-up counts); otherwise 'survey', mixed projects included.
export function projectKind(forms) {
  if (!Array.isArray(forms) || !forms.length) return 'survey';
  if (forms.every(isCountForm)) return 'count';
  return forms.some(isLineForm) && forms.some(isTripForm) ? 'comboio' : 'survey';
}
