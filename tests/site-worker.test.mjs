// Unit tests for the address proxy on antoniotorres.eu: Field and Bici from the same GitHub Pages files.
// The upstream fetch is stubbed: no network.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { biciHead, handle, movedTo, upstreamUrls, publicLocation, PAGES_ORIGIN } from '../worker/site.js';

const PUBLIC = 'https://antoniotorres.eu';
let calls;
let answer;
const realFetch = globalThis.fetch;

beforeEach(() => {
  calls = [];
  answer = () => new Response('<!DOCTYPE html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'max-age=600', ETag: '"abc"' },
  });
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return answer();
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

function req(path, { method = 'GET', headers = {} } = {}) {
  return new Request(PUBLIC + path, { method, headers });
}

test('maps both page paths to the same GitHub Pages files, before and after the rename, query included', () => {
  const pages = (path) => [PAGES_ORIGIN + '/kobo-viewer' + path, PAGES_ORIGIN + '/field' + path];
  for (const base of ['/field', '/bici']) {
    assert.deepEqual(upstreamUrls(PUBLIC + base + '/'), pages('/'));
    assert.deepEqual(upstreamUrls(PUBLIC + base), pages(''));
    assert.deepEqual(upstreamUrls(PUBLIC + base + '/js-1a2b/main.js?v=3'), pages('/js-1a2b/main.js?v=3'));
  }
  for (const path of ['/', '/fieldx/', '/field-old/', '/other/field/', '/bicix', '/bici-viewer', '/field-viewer/', '/kobo-viewer/']) {
    assert.equal(upstreamUrls(PUBLIC + path), null, path);
  }
});

test('asks the renamed repository only when the current one answers 404', async () => {
  answer = () => new Response('missing', { status: 404 });
  const res = await handle(req('/bici/nope.js?x=1'));
  assert.equal(res.status, 404);
  assert.deepEqual(calls.map((c) => c.url), [PAGES_ORIGIN + '/kobo-viewer/nope.js?x=1', PAGES_ORIGIN + '/field/nope.js?x=1']);
  calls = [];
  answer = () => calls.length === 1 ? new Response('missing', { status: 404 }) : new Response('<!DOCTYPE html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
  const renamed = await handle(req('/field/'));
  assert.equal(renamed.status, 200);
  assert.equal(await renamed.text(), '<!DOCTYPE html>');
  assert.deepEqual(calls.map((c) => c.url), [PAGES_ORIGIN + '/kobo-viewer/', PAGES_ORIGIN + '/field/']);
  calls = [];
  answer = () => new Response(null, { status: 304 });
  assert.equal((await handle(req('/field/'))).status, 304);
  assert.equal(calls.length, 1, 'any other answer of the current repository is final');
});

test('keeps GitHub Pages redirects on the address that was asked for', () => {
  assert.equal(publicLocation(PAGES_ORIGIN + '/kobo-viewer/', PUBLIC, '/field'), PUBLIC + '/field/');
  assert.equal(publicLocation(PAGES_ORIGIN + '/kobo-viewer', PUBLIC, '/bici'), PUBLIC + '/bici');
  assert.equal(publicLocation(PAGES_ORIGIN + '/field', PUBLIC, '/bici'), PUBLIC + '/bici');
  assert.equal(publicLocation(PAGES_ORIGIN + '/field/', PUBLIC, '/field'), PUBLIC + '/field/');
  assert.equal(publicLocation('/kobo-viewer/?x=1', PUBLIC, '/bici'), '/bici/?x=1');
  assert.equal(publicLocation('/field/?x=1', PUBLIC, '/bici'), '/bici/?x=1');
  assert.equal(publicLocation('https://example.org/x', PUBLIC, '/bici'), 'https://example.org/x');
  assert.equal(publicLocation(PAGES_ORIGIN + '/other/', PUBLIC, '/bici'), PAGES_ORIGIN + '/other/');
  assert.equal(publicLocation(PAGES_ORIGIN + '/fieldx/', PUBLIC, '/bici'), PAGES_ORIGIN + '/fieldx/');
});

test('the old addresses move straight on to the new ones, keeping the path and query, without asking GitHub Pages', async () => {
  for (const [path, to] of [
    ['/kobo-viewer', '/field'], ['/kobo-viewer/', '/field/'], ['/kobo-viewer/?lang=en', '/field/?lang=en'],
    ['/field-viewer', '/field'], ['/field-viewer/', '/field/'], ['/field-viewer/js-1a2b/main.js?v=3', '/field/js-1a2b/main.js?v=3'],
    ['/bici-viewer', '/bici'], ['/bici-viewer/', '/bici/'], ['/bici-viewer/?lang=en#x', '/bici/?lang=en'],
  ]) {
    const res = await handle(req(path));
    assert.equal(res.status, 302, path);
    assert.equal(res.headers.get('Location'), PUBLIC + to, path);
    assert.equal(res.headers.get('Cache-Control'), 'no-store', path);
  }
  const head = await handle(req('/bici-viewer/', { method: 'HEAD' }));
  assert.equal(head.status, 302);
  assert.equal(calls.length, 0);
  for (const path of ['/field-viewerx/', '/bici-viewer-old', '/other/kobo-viewer/']) assert.equal(movedTo(PUBLIC + path), null, path);
});

test('Bici gets its own title and link preview, and nothing of Field', async () => {
  const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  answer = () => new Response(page, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': String(page.length), ETag: '"abc"' } });
  const bici = await (await handle(req('/bici/'))).text();
  const head = bici.slice(0, bici.indexOf('</head>'));
  assert.match(head, /<title>Bici<\/title>/);
  assert.match(head, /<meta property="og:url" content="https:\/\/antoniotorres\.eu\/bici\/">/);
  assert.match(head, /<meta property="og:title" content="Bici">/);
  assert.doesNotMatch(head.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, ''), /Field|share\.png|og:image/);
  assert.equal(bici.slice(bici.indexOf('</head>')), page.slice(page.indexOf('</head>')), 'only the head changes');
  const field = await (await handle(req('/field/'))).text();
  assert.equal(field, page, 'Field gets the file as it is');
  assert.equal(biciHead('<p>no markers</p>'), '<p>no markers</p>');
  // The page published before this change still had "Field Viewer" as its title: Bici's is written over either.
  const before = page.replace('<title>Field</title>', '<title>Field Viewer</title>');
  assert.match(biciHead(before), /<title>Bici<\/title>/);
  assert.doesNotMatch(biciHead(before), /<title>Field/);
});

test('serves a file with its type and cache headers, sending only cache headers upstream', async () => {
  const res = await handle(req('/field/', {
    headers: { Accept: 'text/html', 'If-None-Match': '"old"', Cookie: 'a=b', Authorization: 'Token x' },
  }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Content-Type'), 'text/html; charset=utf-8');
  assert.equal(res.headers.get('Cache-Control'), 'max-age=600');
  assert.equal(res.headers.get('ETag'), '"abc"');
  assert.equal(await res.text(), '<!DOCTYPE html>');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, PAGES_ORIGIN + '/kobo-viewer/');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.redirect, 'manual');
  assert.deepEqual(Object.keys(calls[0].init.headers).sort(), ['Accept', 'If-None-Match']);
});

test('rewrites the trailing-slash redirect and drops cookies', async () => {
  answer = () => new Response(null, {
    status: 301,
    headers: { Location: PAGES_ORIGIN + '/kobo-viewer/', 'Set-Cookie': 'x=y' },
  });
  const res = await handle(req('/bici'));
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('Location'), PUBLIC + '/bici/');
  assert.equal(res.headers.get('Set-Cookie'), null);
});

test('passes 304 and 404 through, refuses other methods and paths, reports an unreachable origin', async () => {
  answer = () => new Response(null, { status: 304 });
  assert.equal((await handle(req('/field/'))).status, 304);
  answer = () => new Response('missing', { status: 404 });
  assert.equal((await handle(req('/bici/nope.js'))).status, 404);
  answer = () => new Response(null, { status: 200 });
  assert.equal((await handle(req('/field/', { method: 'HEAD' }))).status, 200);
  assert.equal(calls.at(-1).init.method, 'HEAD');
  calls = [];
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const res = await handle(req('/field/', { method }));
    assert.equal(res.status, 405, method);
    assert.equal(res.headers.get('Allow'), 'GET, HEAD');
  }
  assert.equal((await handle(req('/'))).status, 404);
  assert.equal(calls.length, 0);
  globalThis.fetch = async () => { throw new TypeError('network'); };
  assert.equal((await handle(req('/field/'))).status, 502);
});
