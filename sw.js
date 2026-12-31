// JavaScript and CSS live inside this page. A new release takes over only after its complete shell is ready.
const CACHE = 'moi-rashody-v639';
const HTML_SHA256 = '76d26ef765f8a8e21757fff7e09f63e661e928a16be45c6e313aff5fee558f6d';
// the fonts are the app's own files: saved with the page at install, so offline every one of them is at hand
const FONTS = ['GolosText-cyrillic-q5uCsoe9Lv', 'GolosText-latin-q5uCsoe9Lv', 'Unbounded-cyrillic-Yq6W-LOTXC', 'Unbounded-latin-Yq6W-LOTXC',
  // ₽ for each face (it is in neither the Latin nor the Cyrillic file)
  'GolosText-rub400-2626f3c1', 'GolosText-rub500-1ffbb4e5', 'GolosText-rub600-48126017', 'Unbounded-rub500-fd96e1a7', 'Unbounded-rub700-56dd8e8b'].map(f => `./fonts/${f}.woff2`);
// the launch screens of the home-screen app (a 440×956 pt screen: black for the phone's dark appearance, night-blue for the light one) are kept with it too
const FILES = ['./manifest.webmanifest', './icon-tree-192.png', './icon-tree-512.png', './icon-tree-maskable-512.png', './apple-touch-icon-tree.png', './splash-1320x2868-black.png', './splash-1320x2868-dark.png', ...FONTS].map(file => new URL(file, location).href);
// Both navigation URLs share one copy, including when opened with a query string.
const ROOT = new URL('./', location).href;
const PAGE = new URL('./index.html', location).href;
// a spare copy of the page outside the caches: another app on this address may clear every cache but its own
// (the tour calculator's worker does), and the app must still open offline
const spare = (mode, f) => new Promise((ok, no) => { const o = indexedDB.open('moi-rashody-page', 1); o.onupgradeneeded = () => o.result.createObjectStore('page'); o.onerror = () => no(o.error);
  o.onsuccess = () => { const db = o.result; try { const t = db.transaction('page', mode), q = f(t.objectStore('page')); t.oncomplete = () => { db.close(); ok(q.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; } catch (x) { db.close(); no(x); } }; });
async function checkedPage(response) {
  if (!response.ok) throw Error('Page unavailable');
  const bytes = await response.clone().arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(digest, b => b.toString(16).padStart(2, '0')).join('') !== HTML_SHA256) {
    throw Error('Page and worker versions differ');
  }
  return response;
}
const download = url => fetch(url, { cache: 'reload', redirect: 'error' });
async function asset(url) {
  const r = await download(url);
  if (!r.ok || /text\/html/i.test(r.headers.get('Content-Type'))) throw Error('Asset unavailable');
  return r;
}
async function fill(cache, files) {
  await Promise.all(files.map(async url => cache.put(url, await asset(url))));
}

self.addEventListener('install', e => e.waitUntil((async () => {
  // A stale CDN edge or an HTTP 200 maintenance page must not replace a working release.
  const page = await checkedPage(await download(PAGE));
  const cache = await caches.open(CACHE);
  await fill(cache, FILES);
  await cache.put(PAGE, page);
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const page = await (await caches.open(CACHE)).match(PAGE);
  if (page) {
    const html = await page.text();
    await spare('readwrite', s => s.put(html, 'html')).catch(() => {});
    const names = await caches.keys();
    await Promise.all(names.filter(n => /^moi-rashody-v\d+$/.test(n) && n !== CACHE).map(n => caches.delete(n)));
  }
  await self.clients.claim();
})()));

async function spareCopy() {
  // The spare also needs checking: workers predating this release wrote unverified network replies.
  try {
    const html = await spare('readonly', s => s.get('html'));
    if (html) return await checkedPage(new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  } catch {}
  return null;
}
async function serve(cache, url) {
  const hit = cache && await cache.match(url).catch(() => null);
  if (hit) return hit;
  let response = url === PAGE ? await spareCopy() : await asset(url);
  if (!response) {
    // Both stores unavailable and the server may already have the next release.
    // As on first launch, its inline JS/CSS can run together and register its own worker.
    // Never persist that response under the old release's key.
    response = await download(PAGE);
    try { await checkedPage(response); } catch { return response; }
  }
  if (cache) await cache.put(url, response.clone()).catch(() => {});
  return response;
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const request = new URL(e.request.url);
  const url = request.origin + request.pathname;
  const page = url === ROOT || url === PAGE;
  if (!page && !FILES.includes(url)) return;
  const cache = caches.open(CACHE).catch(() => null);
  e.respondWith(cache.then(c => serve(c, page ? PAGE : url)));
  // A sibling app can evict some or all of Cache Storage. Refill even the icons the current screen doesn't need.
  if (page && e.request.mode === 'navigate') e.waitUntil(cache.then(async c => {
    if (!c) return;
    const have = new Set((await c.keys()).map(r => r.url));
    await fill(c, FILES.filter(file => !have.has(file)));
  }).catch(() => {}));
});
