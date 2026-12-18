// Names that never change (the private hub, "Names that never change"): browsers keep tokens, keys and local copies
// under them, so renaming one hides what is already there, with no error. The pages may be renamed; these may not.
// If one of these assertions fails, the change is wrong, not the test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EDITIONS } from '../site/js/edition.js';
import { RELAY_URL } from '../site/js/config.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Bici's names (bici.*, the IndexedDB bici-viewer, bici.moved) are kept, and tested, in its own repository.
test('Field keeps kc.* and the IndexedDB kobo-companion', () => {
  assert.equal(EDITIONS.field.prefix, 'kc.');
  assert.equal(EDITIONS.field.db, 'kobo-companion');
  assert.match(read('site/js/store.js'), /const DB_NAME = EDITION\.db;/);
});

test('the fingerprint of the local copies keeps its kobo-viewer seed', () => {
  assert.ok(read('site/js/projects.js').includes('new TextEncoder().encode(`kobo-viewer\\n${text}`)'));
});

test('the move from GitHub Pages keeps its once-per-tab mark kc.moved', () => {
  const script = read('site/index.html').match(/<script id="address">([\s\S]*?)<\/script>/)[1];
  assert.match(script, /store\.getItem\('kc\.moved'\)/);
  assert.match(script, /store\.setItem\('kc\.moved', '1'\)/);
});

test('the relay keeps its address, saved in browsers: the kobo-relay Worker is never renamed', () => {
  assert.equal(RELAY_URL, 'https://kobo-relay.atorresferreira.workers.dev');
});
