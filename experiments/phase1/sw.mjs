const anchor = '__MANIFEST_HASH__'
const version = 'lab-v3-'+anchor
const shell = ['/', '/app.mts','/contracts.mjs','/fixtures.mjs','/install.mts','/model-store.mts',
  '/scoring.mts','/inference.mts','/inference.worker.mts','/pairing.mts','/probes.mts','/evidence.mts',
  '/icon.svg','/manifest.webmanifest','/synthetic.pdf','/manifest.json']
async function checksum(response) {
  const bytes = await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer())
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache = await caches.open(version)
  const manifest = await fetch('/manifest.json')
  if (!anchor || await checksum(manifest)!==anchor) throw Error('Invalid inventory')
  const {assets} = await manifest.json()
  await cache.addAll(shell)
  for (const {url,hash} of assets) {
    const r = await fetch(url)
    if (!r.ok || await checksum(r)!==hash) throw Error('Runtime mismatch')
    await cache.put(url,r)
  }
  await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith('lab-v') && k!==version) await caches.delete(k)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  const url = new URL(e.request.url)
  e.respondWith((async()=>{
    if(url.origin!==location.origin || e.request.method!=='GET' || url.search) return Response.error()
    if(/^\/parts\/[a-f0-9]{64}$/.test(url.pathname)) return fetch(e.request)
    return await (await caches.open(version)).match(e.request) ?? Response.error()
  })())
})
