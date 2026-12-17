// The page's public address is antoniotorres.eu/field/; GitHub Pages only publishes its files.
// The small script at the top of index.html moves a visit on GitHub Pages there, once per tab.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const script = page.match(/<script id="address">([\s\S]*?)<\/script>/)[1];

function visit(href, store = new Map(), { broken = false } = {}) {
  const url = new URL(href);
  const moves = [];
  const location = {
    hostname: url.hostname, pathname: url.pathname, search: url.search, hash: url.hash,
    replace: (to) => moves.push(to),
  };
  const sessionStorage = {
    getItem: (k) => { if (broken) throw new Error('blocked'); return store.has(k) ? store.get(k) : null; },
    setItem: (k, v) => { if (broken) throw new Error('blocked'); store.set(k, String(v)); },
  };
  vm.runInNewContext(script, { location, sessionStorage });
  return { moves, store };
}

test('the address script comes before any stylesheet or module', () => {
  assert.ok(page.indexOf('<script id="address">') < page.indexOf('<link rel="stylesheet"'));
  assert.ok(page.indexOf('<script id="address">') < page.indexOf('js/main.js'));
});

test('GitHub Pages moves on to Field on antoniotorres.eu, keeping the path, query and hash, before and after the rename', () => {
  for (const repo of ['kobo-viewer', 'field']) {
    assert.deepEqual(visit(`https://antoniotorres-clients.github.io/${repo}/`).moves, ['https://antoniotorres.eu/field/'], repo);
    assert.deepEqual(visit(`https://antoniotorres-clients.github.io/${repo}`).moves, ['https://antoniotorres.eu/field'], repo);
    assert.deepEqual(visit(`https://antoniotorres-clients.github.io/${repo}/index.html?lang=en#tour`).moves,
      ['https://antoniotorres.eu/field/index.html?lang=en#tour'], repo);
  }
});

test('the public address, the Worker address and localhost stay where they are', () => {
  for (const href of ['https://antoniotorres.eu/field/', 'https://antoniotorres.eu/field-viewer/', 'http://localhost:8000/', 'http://127.0.0.1:5500/site/',
    'https://kobo-viewer-site.example.workers.dev/kobo-viewer/']) {
    assert.deepEqual(visit(href).moves, [], href);
  }
});

test('a second visit in the same tab stays, so the two addresses can never bounce', () => {
  const first = visit('https://antoniotorres-clients.github.io/kobo-viewer/');
  assert.equal(first.moves.length, 1);
  assert.deepEqual(visit('https://antoniotorres-clients.github.io/kobo-viewer/', first.store).moves, []);
});

test('without session storage the page stays rather than risk a loop', () => {
  assert.deepEqual(visit('https://antoniotorres-clients.github.io/kobo-viewer/', new Map(), { broken: true }).moves, []);
});

test('the share preview names the public address and its image is served there', () => {
  assert.match(page, /<meta property="og:url" content="https:\/\/antoniotorres\.eu\/field\/">/);
  assert.match(page, /<meta property="og:image" content="https:\/\/antoniotorres\.eu\/field\/share\.png\?v=\d+">/);
  assert.match(page, /<link rel="canonical" href="https:\/\/antoniotorres\.eu\/field\/">/);
});

test('the share card says the same on every network', () => {
  const meta = (attr, key) => page.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)">`))?.[1];
  assert.equal(meta('name', 'twitter:card'), 'summary_large_image');
  for (const key of ['title', 'description', 'image', 'image:alt']) {
    assert.ok(meta('property', `og:${key}`), `og:${key} is missing`);
    assert.equal(meta('name', `twitter:${key}`), meta('property', `og:${key}`), `twitter:${key} differs`);
  }
  assert.equal(meta('name', 'description'), meta('property', 'og:description'));
});
