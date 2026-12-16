// Address proxy for Field and Bici: a stateless Cloudflare Worker on antoniotorres.eu.
//
// GitHub Pages publishes the page once, at antoniotorres-clients.github.io/<repository>/. This Worker serves those same
// files at one address per edition (site/js/edition.js): antoniotorres.eu/field and antoniotorres.eu/bici, so the
// browser keeps showing antoniotorres.eu. The page reads its edition from the address. For Bici the Worker also writes
// the title and the link preview into the HTML, because apps that show a preview run no script. It only serves the
// public files of the page: Kobo and the AI providers are called by the browser directly, never through here. It stores
// nothing and logs nothing.
//
// The repository is kobo-viewer and becomes field: GitHub Pages does not redirect after a rename, so each file is asked
// at the current path first and at the next one when the first answers 404. Either order of rename and paste works.
//
// The old addresses move on to the new ones with the rest of the path, so links shared before keep working: 302 while
// the change is recent (a browser keeps a 301 for ever, which would loop if it were reverted).
//
// Deploy: paste this file into the Worker in the Cloudflare dashboard and add its routes (see README).

export const PAGES_ORIGIN = 'https://antoniotorres-clients.github.io';
export const PAGES_BASES = ['/kobo-viewer', '/field'];
export const BASES = ['/field', '/bici'];
export const MOVED = { '/field-viewer': '/field', '/bici-viewer': '/bici', '/kobo-viewer': '/field' };

// Request headers passed on, so that the browser cache keeps working. Nothing else (no cookies) is sent.
const FORWARDED = ['Accept', 'If-None-Match', 'If-Modified-Since'];

// Bici's title and link preview, written over Field's (the <title> element, and the block between <!-- preview --> and
// <!-- /preview --> in site/index.html). No image yet: a preview without one is better than Field's.
const BICI_HEAD = {
  title: '<title>Bici</title>',
  preview: [
    '<meta property="og:type" content="website">',
    '<meta property="og:url" content="https://antoniotorres.eu/bici/">',
    '<meta property="og:title" content="Bici">',
    '<meta property="og:description" content="Automatic analysis of school bike buses">',
    '<meta name="twitter:card" content="summary">',
  ].join('\n'),
};

const under = (pathname, base) => pathname === base || pathname.startsWith(base + '/');

// The edition's public path for a request, or null for anything else.
export const baseOf = (pathname) => BASES.find((base) => under(pathname, base)) ?? null;

// The new address for an old one, keeping the rest of the path and the query, or null.
export function movedTo(requestUrl) {
  const url = new URL(requestUrl);
  const old = Object.keys(MOVED).find((base) => under(url.pathname, base));
  if (!old) return null;
  return url.origin + MOVED[old] + url.pathname.slice(old.length) + url.search;
}

// The GitHub Pages addresses for a path under one of BASES, in the order they are tried, or null for anything else.
export function upstreamUrls(requestUrl) {
  const url = new URL(requestUrl);
  const base = baseOf(url.pathname);
  if (!base) return null;
  return PAGES_BASES.map((pages) => PAGES_ORIGIN + pages + url.pathname.slice(base.length) + url.search);
}

// A redirect from GitHub Pages (such as /kobo-viewer to /kobo-viewer/) must stay on the edition's public address.
export function publicLocation(location, publicOrigin, base = BASES[0]) {
  if (!location) return location;
  for (const pagesBase of PAGES_BASES) {
    const pages = PAGES_ORIGIN + pagesBase;
    if (location === pages || location.startsWith(pages + '/')) return publicOrigin + base + location.slice(pages.length);
    if (under(location.split(/[?#]/)[0], pagesBase)) return base + location.slice(pagesBase.length);
  }
  return location;
}

// Bici's HTML: its own title and preview. Anything without the markers and a title is left as it is.
export function biciHead(html) {
  const start = html.indexOf('<!-- preview -->');
  const end = html.indexOf('<!-- /preview -->');
  const title = /<title>[^<]*<\/title>/;
  if (start < 0 || end < start || !title.test(html.slice(0, start))) return html;
  return (html.slice(0, start) + BICI_HEAD.preview + html.slice(end + '<!-- /preview -->'.length)).replace(title, BICI_HEAD.title);
}

function reply(status, message, extra = {}) {
  return new Response(message + '\n', {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

export async function handle(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'Only GET and HEAD', { Allow: 'GET, HEAD' });

  const moved = movedTo(request.url);
  if (moved) return reply(302, 'Moved', { Location: moved });
  const url = new URL(request.url);
  const base = baseOf(url.pathname);
  const targets = upstreamUrls(request.url);
  if (!targets) return reply(404, 'Not found');

  const headers = {};
  for (const name of FORWARDED) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }

  let upstream;
  try {
    for (const target of targets) {
      if (upstream) await upstream.body?.cancel();
      upstream = await fetch(target, { method: request.method, headers, redirect: 'manual' });
      if (upstream.status !== 404) break;
    }
  } catch {
    return reply(502, 'The page could not be reached');
  }

  const out = new Headers(upstream.headers);
  out.delete('Set-Cookie');
  const location = out.get('Location');
  if (location) out.set('Location', publicLocation(location, url.origin, base));
  const html = /^text\/html/i.test(out.get('Content-Type') || '');
  if (base === '/bici' && html && upstream.status === 200 && request.method === 'GET') {
    out.delete('Content-Length');
    return new Response(biciHead(await upstream.text()), { status: 200, statusText: upstream.statusText, headers: out });
  }
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}

export default {
  fetch: (request) => handle(request),
};
