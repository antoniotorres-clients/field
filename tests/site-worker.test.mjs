// Unit tests for the address proxy on antoniotorres.eu: Field Viewer and Bici Viewer from the same GitHub Pages files.
// The upstream fetch is stubbed: no network.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { biciHead, handle, upstreamUrl, publicLocation, PAGES_ORIGIN } from '../worker/site.js';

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

test('maps both page paths to the same GitHub Pages files, query included', () => {
  for (const base of ['/field-viewer', '/bici-viewer']) {
    assert.equal(upstreamUrl(PUBLIC + base + '/'), PAGES_ORIGIN + '/kobo-viewer/');
    assert.equal(upstreamUrl(PUBLIC + base), PAGES_ORIGIN + '/kobo-viewer');
    assert.equal(upstreamUrl(PUBLIC + base + '/js-1a2b/main.js?v=3'), PAGES_ORIGIN + '/kobo-viewer/js-1a2b/main.js?v=3');
  }
  for (const path of ['/', '/field-viewer-old/', '/other/field-viewer/', '/bici-viewerx', '/bici', '/kobo-viewer/']) {
    assert.equal(upstreamUrl(PUBLIC + path), null, path);
  }
});

test('keeps GitHub Pages redirects on the address that was asked for', () => {
  assert.equal(publicLocation(PAGES_ORIGIN + '/kobo-viewer/', PUBLIC, '/field-viewer'), PUBLIC + '/field-viewer/');
  assert.equal(publicLocation(PAGES_ORIGIN + '/kobo-viewer', PUBLIC, '/bici-viewer'), PUBLIC + '/bici-viewer');
  assert.equal(publicLocation('/kobo-viewer/?x=1', PUBLIC, '/bici-viewer'), '/bici-viewer/?x=1');
  assert.equal(publicLocation('https://example.org/x', PUBLIC, '/bici-viewer'), 'https://example.org/x');
  assert.equal(publicLocation(PAGES_ORIGIN + '/other/', PUBLIC, '/bici-viewer'), PAGES_ORIGIN + '/other/');
});

test('the old address moves on to Field Viewer, keeping the path and query, without asking GitHub Pages', async () => {
  for (const [path, to] of [['/kobo-viewer', '/field-viewer'], ['/kobo-viewer/', '/field-viewer/'], ['/kobo-viewer/?lang=en', '/field-viewer/?lang=en']]) {
    const res = await handle(req(path));
    assert.equal(res.status, 302, path);
    assert.equal(res.headers.get('Location'), PUBLIC + to, path);
  }
  assert.equal(calls.length, 0);
});

test('Bici Viewer gets its own title and link preview, and nothing of Field Viewer', async () => {
  const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  answer = () => new Response(page, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': String(page.length), ETag: '"abc"' } });
  const bici = await (await handle(req('/bici-viewer/'))).text();
  const head = bici.slice(0, bici.indexOf('</head>'));
  assert.match(head, /<title>Bici Viewer<\/title>/);
  assert.match(head, /<meta property="og:url" content="https:\/\/antoniotorres\.eu\/bici-viewer\/">/);
  assert.match(head, /<meta property="og:title" content="Bici Viewer">/);
  assert.doesNotMatch(head.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, ''), /Field Viewer|share\.png|og:image/);
  assert.equal(bici.slice(bici.indexOf('</head>')), page.slice(page.indexOf('</head>')), 'only the head changes');
  const field = await (await handle(req('/field-viewer/'))).text();
  assert.equal(field, page, 'Field Viewer gets the file as it is');
  assert.equal(biciHead('<p>no markers</p>'), '<p>no markers</p>');
});

test('serves a file with its type and cache headers, sending only cache headers upstream', async () => {
  const res = await handle(req('/field-viewer/', {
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
  const res = await handle(req('/bici-viewer'));
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('Location'), PUBLIC + '/bici-viewer/');
  assert.equal(res.headers.get('Set-Cookie'), null);
});

test('passes 304 and 404 through, refuses other methods and paths, reports an unreachable origin', async () => {
  answer = () => new Response(null, { status: 304 });
  assert.equal((await handle(req('/field-viewer/'))).status, 304);
  answer = () => new Response('missing', { status: 404 });
  assert.equal((await handle(req('/bici-viewer/nope.js'))).status, 404);
  answer = () => new Response(null, { status: 200 });
  assert.equal((await handle(req('/field-viewer/', { method: 'HEAD' }))).status, 200);
  assert.equal(calls.at(-1).init.method, 'HEAD');
  calls = [];
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const res = await handle(req('/field-viewer/', { method }));
    assert.equal(res.status, 405, method);
    assert.equal(res.headers.get('Allow'), 'GET, HEAD');
  }
  assert.equal((await handle(req('/'))).status, 404);
  assert.equal(calls.length, 0);
  globalThis.fetch = async () => { throw new TypeError('network'); };
  assert.equal((await handle(req('/field-viewer/'))).status, 502);
});
