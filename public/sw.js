// MrBuck public shell service worker — strict allowlist only.
// INVARIANT: Never caches statements, financial payloads, query URLs, or signalling traffic.
const CACHE_NAME = 'mrbuck-shell-v1'
const PRECACHE_ALLOWLIST = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
]

function isAllowedPublicAsset(url) {
  if (url.origin !== self.location.origin) return false
  if (url.search || url.hash) return false
  if (PRECACHE_ALLOWLIST.includes(url.pathname)) return true
  if (/^\/assets\/[A-Za-z0-9._-]+\.(?:js|css|wasm|svg|png)$/.test(url.pathname)) return true
  if (/^\/ai-runtime\/(?:transformers\.js|ort-wasm-simd-threaded\.asyncify\.(?:mjs|wasm))$/.test(url.pathname)) {
    return true
  }
  return false
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ALLOWLIST))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('mrbuck-shell-') && k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (!isAllowedPublicAsset(url)) return

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request)
      if (cached) return cached
      const response = await fetch(request)
      if (response.ok && response.type === 'basic') {
        await cache.put(request, response.clone())
      }
      return response
    }),
  )
})
