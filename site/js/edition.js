// The page this repository publishes (owner decisions of 2026-12-14 and 2026-12-16): Field, with its address, name,
// demos, kinds of project and place in the browser. Bici, which shared this code until then, has its own repository
// (antoniotorres-clients/bici); neither shows or names the other. The inline script "edition" in index.html names the
// edition on <html>; markup of the edition carries data-only (app.css hides the rest). Pure, with no imports, so that
// every module can read it.
//
// A new product: its recogniser in kind.js (formClass and familyOf), and its kind in `kinds`. kind.js keeps Bici's
// recognisers, so that a bike bus project never shows here as surveys.
export const EDITIONS = {
  // Field work in town or in nature: surveys and pedestrian counts. Its storage keeps the names from before the split,
  // so the tokens, keys and local copies already in a browser stay where they were.
  field: { name: 'Field', path: '/field', demos: ['survey', 'count'], kinds: ['survey', 'count'], prefix: 'kc.', db: 'kobo-companion', file: 'field' },
};

const named = globalThis.document?.documentElement?.dataset?.edition;
export const EDITION_ID = Object.hasOwn(EDITIONS, named ?? '') ? named : 'field';
export const EDITION = EDITIONS[EDITION_ID];

// The name under which this edition keeps a value in localStorage or sessionStorage.
export const storageKey = (name) => EDITION.prefix + name;
