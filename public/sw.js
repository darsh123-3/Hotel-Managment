// Keeps the app opening without internet. Files whose names change with every release come from the cache.
// Everything else is fetched fresh, and the last good copy is used only when the network fails.
const CACHE = 'atithi-v2'
const FIXED = /^\/_next\/static\/|\.(?:woff2|svg|png|ico)$/
const PAGES = ['/', '/login', '/rooms', '/calendar', '/bookings', '/guests', '/housekeeping', '/pos', '/kitchen', '/events', '/stock', '/rates', '/enquiries', '/accounts', '/books', '/night-audit', '/reports', '/settings', '/stay-desk/0', '/i18n/dict.txt']
// One page serves every stay: it reads the booking from the address, and the data is already in the browser.
const keyOf = (url) => url.origin + url.pathname.replace(/^\/stay-desk\/.+/, '/stay-desk/0')
const put = async (key, res) => { if (res.ok && !res.redirected) await (await caches.open(CACHE)).put(key, res.clone()); return res }
/** A saved page is no use without its scripts and styles, so those are kept with it. */
const keepPage = async (path) => {
  const url = new URL(path, location.origin), res = await put(keyOf(url), await fetch(url))
  if (!res.headers.get('content-type')?.includes('html')) return
  const files = new Set((await res.clone().text()).match(/\/_next\/static\/[^"'\\\s<>)]+/g))
  await Promise.all([...files].map(async (f) => (await caches.match(f)) || put(f, await fetch(f))))
}
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) =>
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('atithi-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
    .then(async () => { for (const p of PAGES) await keepPage(p).catch(() => {}) })))
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url)
  // Page data (RSC) is left alone: when it fails, Next.js opens the page itself, which is saved here.
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.searchParams.has('_rsc') || req.headers.get('RSC')) return
  // Saving happens on the side: a full disk must never stop a page from opening.
  const keep = (key) => (res) => { if (res.ok && !res.redirected) { const copy = res.clone(); e.waitUntil(put(key, copy).catch(() => {})) } return res }
  if (FIXED.test(url.pathname)) return e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(keep(req))))
  e.respondWith(fetch(req).then(keep(keyOf(url))).catch(async () => (await caches.match(keyOf(url))) || (req.mode === 'navigate' && (await caches.match(location.origin + '/'))) || Response.error()))
})
