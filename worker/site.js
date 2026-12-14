// Address proxy for Field Viewer and Bici Viewer: a stateless Cloudflare Worker on antoniotorres.eu.
//
// GitHub Pages publishes the page once, at antoniotorres-clients.github.io/kobo-viewer/ (the repository's name). This
// Worker serves those same files at one address per edition (site/js/edition.js): antoniotorres.eu/field-viewer and
// antoniotorres.eu/bici-viewer, so the browser keeps showing antoniotorres.eu. The page reads its edition from the
// address. For Bici Viewer the Worker also writes the title and the link preview into the HTML, because apps that show a
// preview run no script. It only serves the public files of the page: Kobo and the AI providers are called by the
// browser directly, never through here. It stores nothing and logs nothing.
//
// The old address antoniotorres.eu/kobo-viewer moves on to Field Viewer, so links shared before keep working.
//
// Deploy: paste this file into the Worker in the Cloudflare dashboard and add its routes (see README).

export const PAGES_ORIGIN = 'https://antoniotorres-clients.github.io';
export const PAGES_BASE = '/kobo-viewer';
export const BASES = ['/field-viewer', '/bici-viewer'];
export const OLD_BASE = '/kobo-viewer';

// Request headers passed on, so that the browser cache keeps working. Nothing else (no cookies) is sent.
const FORWARDED = ['Accept', 'If-None-Match', 'If-Modified-Since'];

// Bici Viewer's title and link preview, written over Field Viewer's (the block between <!-- preview --> and
// <!-- /preview --> in site/index.html). No image yet: a preview without one is better than Field Viewer's.
const BICI_HEAD = {
  title: '<title>Bici Viewer</title>',
  preview: [
    '<meta property="og:type" content="website">',
    '<meta property="og:url" content="https://antoniotorres.eu/bici-viewer/">',
    '<meta property="og:title" content="Bici Viewer">',
    '<meta property="og:description" content="Automatic analysis of school bike buses">',
    '<meta name="twitter:card" content="summary">',
  ].join('\n'),
};

const under = (pathname, base) => pathname === base || pathname.startsWith(base + '/');

// The edition's public path for a request, or null for anything else.
export const baseOf = (pathname) => BASES.find((base) => under(pathname, base)) ?? null;

// The GitHub Pages address for a path under one of BASES, or null for anything else.
export function upstreamUrl(requestUrl) {
  const url = new URL(requestUrl);
  const base = baseOf(url.pathname);
  if (!base) return null;
  return PAGES_ORIGIN + PAGES_BASE + url.pathname.slice(base.length) + url.search;
}

// A redirect from GitHub Pages (such as /kobo-viewer to /kobo-viewer/) must stay on the edition's public address.
export function publicLocation(location, publicOrigin, base = BASES[0]) {
  if (!location) return location;
  const pages = PAGES_ORIGIN + PAGES_BASE;
  if (location === pages || location.startsWith(pages + '/')) return publicOrigin + base + location.slice(pages.length);
  if (under(location.split(/[?#]/)[0], PAGES_BASE)) return base + location.slice(PAGES_BASE.length);
  return location;
}

// Bici Viewer's HTML: its own title and preview. Anything without both markers is left as it is.
export function biciHead(html) {
  const start = html.indexOf('<!-- preview -->');
  const end = html.indexOf('<!-- /preview -->');
  if (start < 0 || end < start || !html.includes('<title>Field Viewer</title>')) return html;
  return (html.slice(0, start) + BICI_HEAD.preview + html.slice(end + '<!-- /preview -->'.length))
    .replace('<title>Field Viewer</title>', BICI_HEAD.title);
}

function reply(status, message, extra = {}) {
  return new Response(message + '\n', {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

export async function handle(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply(405, 'Only GET and HEAD', { Allow: 'GET, HEAD' });

  const url = new URL(request.url);
  if (under(url.pathname, OLD_BASE)) {
    return reply(302, 'Moved to Field Viewer', { Location: url.origin + BASES[0] + url.pathname.slice(OLD_BASE.length) + url.search });
  }
  const base = baseOf(url.pathname);
  const target = upstreamUrl(request.url);
  if (!target) return reply(404, 'Not found');

  const headers = {};
  for (const name of FORWARDED) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }

  let upstream;
  try {
    upstream = await fetch(target, { method: request.method, headers, redirect: 'manual' });
  } catch {
    return reply(502, 'The page could not be reached');
  }

  const out = new Headers(upstream.headers);
  out.delete('Set-Cookie');
  const location = out.get('Location');
  if (location) out.set('Location', publicLocation(location, url.origin, base));
  const html = /^text\/html/i.test(out.get('Content-Type') || '');
  if (base === '/bici-viewer' && html && upstream.status === 200 && request.method === 'GET') {
    out.delete('Content-Length');
    return new Response(biciHead(await upstream.text()), { status: 200, statusText: upstream.statusText, headers: out });
  }
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}

export default {
  fetch: (request) => handle(request),
};
