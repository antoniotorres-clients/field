// Field and Bici: one code base, two pages that never show each other (site/js/edition.js). Each project
// shows on one page only, each page keeps its own storage, and each login screen offers only its own demos.
// All data is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseForm } from '../site/js/form.js';
import { familyOf, formClass } from '../site/js/kind.js';
import { editionUids } from '../site/js/projects.js';
import { EDITIONS, EDITION_ID, storageKey } from '../site/js/edition.js';

const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const read = (path) => readFileSync(new URL(`../site/${path}`, import.meta.url), 'utf8');
const page = read('index.html');

/* ---------- which page this is ---------- */
const script = page.match(/<script id="edition">([\s\S]*?)<\/script>/)[1];
function editionAt(href) {
  const url = new URL(href);
  const attributes = {};
  const icons = ['favicon.png', 'favicon.svg', 'apple-touch-icon.png'].map((href) => {
    const link = { href, getAttribute: () => link.href, setAttribute: (_, v) => { link.href = v; } };
    return link;
  });
  const document = { title: 'Field', documentElement: { setAttribute: (k, v) => { attributes[k] = v; } }, querySelectorAll: () => icons };
  vm.runInNewContext(script, { location: { hostname: url.hostname, pathname: url.pathname, search: url.search }, document });
  return { edition: attributes['data-edition'], title: document.title, icons: icons.map((l) => l.href) };
}

test('the address names the page before anything is drawn', () => {
  assert.ok(page.indexOf('<script id="edition">') < page.indexOf('<link rel="stylesheet"'));
  assert.ok(page.indexOf('<script id="edition">') < page.indexOf('<body'));
  // /bici-viewer is the old address: the Worker moves it on, but until the new Worker is pasted it still serves the page.
  for (const href of ['https://antoniotorres.eu/bici/', 'https://antoniotorres.eu/bici', 'https://antoniotorres.eu/bici/?lang=en',
    'https://antoniotorres.eu/bici-viewer/', 'https://antoniotorres.eu/bici-viewer',
    'http://localhost:8000/?edition=bici', 'http://127.0.0.1:5500/site/index.html?lang=en&edition=bici']) {
    assert.deepEqual(editionAt(href), { edition: 'bici', title: 'Bici', icons: ['favicon-bici.png', 'favicon-bici.svg', 'apple-touch-icon-bici.png'] }, href);
  }
  for (const href of ['https://antoniotorres.eu/field/', 'https://antoniotorres.eu/field/?edition=bici', 'https://antoniotorres.eu/field-viewer/', 'http://localhost:8000/',
    'https://antoniotorres.eu/bicix/', 'https://antoniotorres.eu/bici-viewerx/', 'https://antoniotorres.eu/field/bici/',
    'https://antoniotorres-clients.github.io/kobo-viewer/', 'https://antoniotorres-clients.github.io/field/', 'http://localhost:8000/?edition=bicix']) {
    assert.deepEqual(editionAt(href), { edition: 'field', title: 'Field', icons: ['favicon.png', 'favicon.svg', 'apple-touch-icon.png'] }, href);
  }
});

test('the icons that Bici asks for exist', () => {
  const files = readdirSync(new URL('../site/', import.meta.url));
  for (const icon of editionAt('https://antoniotorres.eu/bici/').icons) assert.ok(files.includes(icon), icon);
});

/* ---------- storage ---------- */
test('Field keeps the storage names from before the split, and Bici has its own', async () => {
  assert.equal(EDITION_ID, 'field'); // without a document, as in these tests
  assert.equal(storageKey('token'), 'kc.token');
  assert.equal(EDITIONS.field.db, 'kobo-companion');
  globalThis.document = { documentElement: { dataset: { edition: 'bici' } } };
  try {
    const bici = await import('../site/js/edition.js?bici');
    assert.equal(bici.EDITION_ID, 'bici');
    assert.equal(bici.storageKey('token'), 'bici.token');
  } finally {
    delete globalThis.document;
  }
  const prefixes = Object.values(EDITIONS).map((e) => e.prefix);
  const dbs = Object.values(EDITIONS).map((e) => e.db);
  assert.equal(new Set(prefixes).size, prefixes.length);
  assert.equal(new Set(dbs).size, dbs.length);
  for (const a of prefixes) for (const b of prefixes) if (a !== b) assert.ok(!a.startsWith(b), `${a} inside ${b}`);
});

test('every name the page stores goes through the edition, so one page never reads the other\'s token', () => {
  for (const f of readdirSync(new URL('../site/js/', import.meta.url)).filter((f) => f.endsWith('.js') && f !== 'edition.js')) {
    const code = read(`js/${f}`);
    assert.doesNotMatch(code, /['"`](kc|bici)\.[a-z]/i, f);
    assert.doesNotMatch(code, /indexedDB\.open\((?!DB_NAME)/, f);
  }
});

/* ---------- which projects each page shows ---------- */
const line = formClass(parseForm(load('bikebus-line-form.json')));
const trip = formClass(parseForm(load('bikebus-trip-form.json')));
const count = formClass(parseForm(load('count-form.json')));
const survey = formClass(parseForm(load('form.json')));

test('each form has its class, and a project its family', () => {
  assert.deepEqual([line, trip, count, survey], ['line', 'trip', 'count', 'survey']);
  assert.equal(familyOf([line, trip, survey]), 'comboio');
  assert.equal(familyOf([line]), 'comboio', 'a bike bus project being set up is already a bike bus project');
  assert.equal(familyOf([count, count]), 'count');
  assert.equal(familyOf([count, survey]), 'survey');
  assert.equal(familyOf([survey]), 'survey');
});

test('a project shows on one page only, and on none while a form is not read', () => {
  const items = [
    { uid: 'a1', name: 'T25012 Menongue - Agregado' }, { uid: 'a2', name: 'T25012 Menongue - Grupo focal' },
    { uid: 'b1', name: 'T26001 Escola Alfa - Linhas' }, { uid: 'b2', name: 'T26001 Escola Alfa - Viagens' }, { uid: 'b3', name: 'T26001 Escola Alfa - Famílias' },
    { uid: 'c1', name: 'T26002 Baixa - Contagem norte' }, { uid: 'c2', name: 'T26002 Baixa - Contagem sul' },
    { uid: 'd1', name: 'Inquérito sem código' }, { uid: 'e1', name: 'Linhas sem código' },
    { uid: 'f1', name: 'T26003 Escola Beta - Linhas' }, { uid: 'f2', name: 'T26003 Escola Beta - Famílias' },
  ];
  const classes = { a1: survey, a2: survey, b1: line, b2: trip, b3: survey, c1: count, c2: count, d1: survey, e1: line, f1: line };
  const on = (kinds) => [...editionUids(items, (uid) => classes[uid], kinds)].sort();
  assert.deepEqual(on(EDITIONS.field.kinds), ['a1', 'a2', 'c1', 'c2', 'd1']);
  assert.deepEqual(on(EDITIONS.bici.kinds), ['b1', 'b2', 'b3', 'e1']);
  // f2 has no class yet: Escola Beta waits on both pages, even though its line form is known.
  const all = [...on(EDITIONS.field.kinds), ...on(EDITIONS.bici.kinds)];
  assert.ok(!all.includes('f1') && !all.includes('f2'));
  assert.equal(new Set(all).size, all.length, 'no survey on both pages');
});

/* ---------- each page's own markup ---------- */
test('each login screen offers only the demos of its page, and every demo of its page', () => {
  const blocks = [...page.matchAll(/<p class="gatedemo" data-only="(\w+)">([\s\S]*?)<\/p>/g)];
  assert.deepEqual(blocks.map((m) => m[1]).sort(), Object.keys(EDITIONS).sort());
  for (const [, id, html] of blocks) {
    assert.deepEqual([...html.matchAll(/data-demo="(\w+)"/g)].map((m) => m[1]), EDITIONS[id].demos, id);
  }
  assert.equal([...page.matchAll(/data-demo="/g)].length, blocks.reduce((n, m) => n + [...m[2].matchAll(/data-demo="/g)].length, 0), 'no demo button outside them');
});

test('markup of one page names a page that exists, and each page has its name and subtitle', () => {
  const ids = [...page.matchAll(/data-only="([^"]+)"/g)].flatMap((m) => m[1].split(' '));
  assert.ok(ids.length);
  for (const id of ids) assert.ok(Object.hasOwn(EDITIONS, id), id);
  for (const [id, e] of Object.entries(EDITIONS)) {
    assert.match(page, new RegExp(`<div data-only="${id}"><b>${e.name}</b><span>[^<]+</span></div>`), id);
    assert.match(page, new RegExp(`<span data-only="${id}">${e.name}</span>`), id);
  }
  const css = read('css/app.css');
  for (const id of Object.keys(EDITIONS)) assert.ok(css.includes(`html[data-edition="${id}"] [data-only]:not([data-only~="${id}"])`), id);
});

test('Field never names Bici outside the markup for Bici, and the reverse', () => {
  const body = page.slice(page.indexOf('<body')).replace(/<!--[\s\S]*?-->/g, '');
  const outside = (id) => body.replace(new RegExp(`<(\\w+)[^>]*data-only="${id}"[^>]*>[\\s\\S]*?</\\1>`, 'g'), '');
  // The bike bus sections and the count sections are drawn only for their kind of project, which only one page has.
  const shared = (html) => html.replace(/<(\w+)[^>]*class="[^"]*\b(bike-data|count-data)\b[^"]*"[^>]*>[\s\S]*?<\/\1>/g, '');
  assert.doesNotMatch(shared(outside('bici')), /\bBici\b/);
  assert.doesNotMatch(shared(outside('field')), /\bField\b(?! Counter)|Kobo Viewer/);
});

test('no page is called a Viewer any more: not in the markup, nor in any text of the code', () => {
  assert.doesNotMatch(page.replace(/<!--[\s\S]*?-->/g, ''), /Viewer/);
  for (const f of readdirSync(new URL('../site/js/', import.meta.url)).filter((f) => f.endsWith('.js'))) {
    for (const m of read(`js/${f}`).matchAll(/(['"`])(?:(?!\1)[^\n\\]|\\.)*\1/g)) assert.doesNotMatch(m[0], /Viewer/, `js/${f}: ${m[0].slice(0, 80)}`);
  }
});
