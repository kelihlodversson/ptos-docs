import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const host = 'https://docs.ptos.dev';
const dist = new URL('../dist/', import.meta.url);
const upstreamSource = /^(?:\/(?:source\/tos\.hyp|freemint\/tos\.hyp|tos\.hyp|th-otto\/udo)(?:\/|$)|\/source\/(?:historical|import)-report\.json$)/i;
const pages = new Map();
for (const path of readdirSync(dist, { recursive: true }).filter(path => path.endsWith('.html'))) {
  const html = readFileSync(new URL(path, dist), 'utf8');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, `Duplicate ID in ${path}`);
  const route = '/' + path.replace(/index\.html$/, '');
  const redirect = /<meta http-equiv="refresh" content="0;url=([^"]+)">/.exec(html)?.[1];
  const canonical = new URL(redirect ?? route, host).href;
  if (redirect) assert.ok(html.includes(`<a href="${redirect}">`), `Missing redirect link for ${path}`);
  assert.ok(html.includes(`rel="canonical" href="${canonical}"`), `Wrong canonical URL for ${path}`);
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1];
  if (route.startsWith('/historical/')) {
    assert.ok(redirect && main === undefined, `Published archive article ${route}`);
  }
  pages.set(path, { html, ids, route, redirect, main });
}
assert.ok(pages.size > 0, 'Build the site first');

let links = 0;
for (const { html, route, redirect } of pages.values()) {
  for (const [, attribute] of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const { origin, pathname, hash } = new URL(attribute.replaceAll('&amp;', '&'), host + route);
    if (route !== '/sources/' && upstreamSource.test(pathname)) {
      assert.match(pathname, /\/bilder\/gif\/[\w.-]+\.gif$/i, `${route} links to upstream material ${pathname} outside Sources and licensing`);
    }
    if (origin !== host) continue;
    if (!redirect) assert.ok(!pathname.startsWith('/historical/'), `${route} links to an old archive URL ${pathname}`);
    const decoded = decodeURIComponent(pathname);
    const file = decoded.endsWith('/') ? join(decoded, 'index.html') : decoded;
    const url = new URL(file.slice(1), dist);
    assert.ok(existsSync(url) && statSync(url).isFile(), `${route} links to missing ${pathname}`);
    if (hash) assert.ok(pages.get(file.slice(1))?.ids.includes(decodeURIComponent(hash.slice(1))),
      `${route} links to missing fragment ${pathname}${hash}`);
    links++;
  }
}
const manualRoots = ['/subsystems/', '/os-variants/', '/conventions/', '/gfa-basic/'];
const indexRoutes = ['/search/', '/topics/', '/functions/', '/sources/'];
const byRoute = new Map([...pages.values()].map(page => [page.route, page]));
const reachable = new Set(manualRoots);
for (const route of reachable) {
  const page = byRoute.get(route);
  const destinations = page?.redirect ? [page.redirect] :
    [...(page?.main ?? '').matchAll(/<a\b[^>]*\shref="([^"]+)"/g)].map(match => match[1]);
  for (const destination of destinations) {
    const { origin, pathname } = new URL(destination, host + route);
    if (origin === host && !indexRoutes.includes(pathname) && pathname !== '/' &&
        pathname.endsWith('/') && byRoute.has(pathname)) reachable.add(pathname);
  }
}
const sectionPages = [...byRoute.values()].filter(page => !page.redirect && manualRoots.some(root => page.route.startsWith(root)));
for (const { route } of sectionPages) assert.ok(reachable.has(route), `Missing navigation from a manual section to ${route}`);
console.log(`Verified navigation to ${sectionPages.length} manual section pages`);
console.log(`Checked ${links} internal resource and fragment links across ${pages.size} pages`);
