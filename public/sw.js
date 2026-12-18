// Keeps the app shell available so Tino opens even on a weak connection.
// Only same-origin files are cached: the user's data always comes from the network.
const CACHE = 'tino-v1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add('./')).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('tino-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  if (request.mode === 'navigate') {
    e.respondWith(
      fetch(request)
        .then((r) => {
          if (r.ok) {
            const copy = r.clone()
            e.waitUntil(caches.open(CACHE).then((c) => c.put('./', copy)))
          }
          return r
        })
        .catch(() => caches.match('./')),
    )
    return
  }
  // file names in assets/ carry a content hash, so a cached copy is never stale
  if (request.url.includes('/assets/')) {
    e.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((r) => {
        if (r.ok) {
          const copy = r.clone()
          e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)))
        }
        return r
      })),
    )
  }
})
