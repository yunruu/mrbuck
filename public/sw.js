// MrBuck public shell service worker — strict allowlist only.
// INVARIANT: Never caches statements, financial payloads, query URLs, or signalling traffic.
// Delays activation across open tabs (no forced skipWaiting/clients.claim) so in-flight reviews/chunks stay intact.
const CACHE_NAME = 'mrbuck-shell-v2'
const PRECACHE_ALLOWLIST = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
]

function isNavigationShell(pathname) {
  return pathname === '/' || pathname === '/index.html' || pathname === '/manifest.webmanifest'
}

function isHashedOrPinnedAsset(pathname) {
  if (/^\/assets\/[A-Za-z0-9._-]+\.(?:js|mjs|css|wasm|svg|png)$/.test(pathname)) return true
  if (/^\/ai-runtime\/(?:transformers\.js|ort-wasm-simd-threaded\.asyncify\.(?:mjs|wasm))$/.test(pathname)) {
    return true
  }
  return false
}

function isAllowedPublicAsset(url) {
  if (url.origin !== self.location.origin) return false
  if (url.search || url.hash) return false
  if (PRECACHE_ALLOWLIST.includes(url.pathname)) return true
  return isHashedOrPinnedAsset(url.pathname)
}

function isValidCacheableResponse(pathname, response) {
  if (response.status !== 200 || response.type !== 'basic') return false
  const contentType = (response.headers.get('content-type') || '').toLowerCase()
  if (/\.(?:js|mjs|css|wasm|png|svg)$/.test(pathname) && contentType.includes('text/html')) {
    return false
  }
  return true
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ALLOWLIST)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('mrbuck-shell-') && k !== CACHE_NAME).map((k) => caches.delete(k)),
        ),
      ),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (!isAllowedPublicAsset(url)) return

  if (isNavigationShell(url.pathname)) {
    // Network-first with offline cache fallback so fresh index.html is never permanently pinned.
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const fresh = await fetch(request)
          if (isValidCacheableResponse(url.pathname, fresh)) {
            await cache.put(request, fresh.clone())
          }
          return fresh
        } catch {
          const cached = await cache.match(request)
          return cached ?? Response.error()
        }
      }),
    )
    return
  }

  // Immutable content-hashed assets & pinned public runtime: cache-first.
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request)
      if (cached) return cached
      const response = await fetch(request)
      if (isValidCacheableResponse(url.pathname, response)) {
        await cache.put(request, response.clone())
      }
      return response
    }),
  )
})
