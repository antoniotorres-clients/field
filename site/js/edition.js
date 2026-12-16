// The pages that share this code (owner decision, 2026-12-14). Each has its own address, name, demos, kinds of project
// and place in the browser, and neither shows or names the other. The inline script "edition" in index.html reads the
// address before anything is drawn and names the edition on <html>; markup of one edition only carries data-only
// (app.css hides the rest). Pure, with no imports, so that every module can read it.
//
// A new product: its recogniser in kind.js (formClass and familyOf), and its kind in the `kinds` of one edition.
// A new edition: one entry here, one line in the script "edition", one rule in app.css and its routes in worker/site.js.
export const EDITIONS = {
  // Field work in town or in nature: surveys and pedestrian counts. Its storage keeps the names from before the split,
  // so the tokens, keys and local copies already in a browser stay where they were.
  field: { name: 'Field', path: '/field', demos: ['survey', 'count'], kinds: ['survey', 'count'], prefix: 'kc.', db: 'kobo-companion', file: 'field' },
  // Bike culture: school bike buses. Its IndexedDB keeps the name it had as Bici Viewer, for the same reason.
  bici: { name: 'Bici', path: '/bici', demos: ['bikebus'], kinds: ['comboio'], prefix: 'bici.', db: 'bici-viewer', file: 'bici' },
};

const named = globalThis.document?.documentElement?.dataset?.edition;
export const EDITION_ID = Object.hasOwn(EDITIONS, named ?? '') ? named : 'field';
export const EDITION = EDITIONS[EDITION_ID];

// The name under which this edition keeps a value in localStorage or sessionStorage.
export const storageKey = (name) => EDITION.prefix + name;
