// Serve ONLY the built synthetic Phase 6 Gate 2 benchmark + static 3-file AI runtime.
// No Vite dev server routes, no vault, no statements, no remote downloads.
import { createServer as createHttpServer } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { localRuntime } from '../../vite.ai.ts'

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const OUT_DIR = resolve(ROOT, '.npm-cache/ai-benchmark-dist')
const PORT = Number(process.env.AI_BENCH_PORT || 4176)
const LAN = process.argv.includes('--lan')
const CERT_PATH = resolve(ROOT, process.env.AI_BENCH_CERT || 'experiments/phase1/.local/cert.pem')
const KEY_PATH = resolve(ROOT, process.env.AI_BENCH_KEY || 'experiments/phase1/.local/key.pem')

const MIME = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.wasm', 'application/wasm'],
])

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "connect-src 'self' data: blob:",
  "img-src data:",
  "style-src 'unsafe-inline'",
  "frame-ancestors 'none'",
].join('; ')

await build({
  configFile: false,
  logLevel: 'silent',
  root: resolve(ROOT, 'src/test-harness'),
  plugins: [localRuntime()],
  optimizeDeps: { exclude: ['libsodium-wrappers-sumo', 'libsodium-sumo'] },
  build: {
    outDir: OUT_DIR,
    emptyOutDir: true,
    target: 'es2023',
    rollupOptions: {
      input: resolve(ROOT, 'src/test-harness/ai-benchmark.html'),
    },
  },
})

function handler(req, res) {
  if (req.method !== 'GET') {
    res.writeHead(404).end()
    return
  }
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
  const rel = pathname === '/' ? 'ai-benchmark.html' : pathname.replace(/^\/+/, '')
  const file = resolve(OUT_DIR, rel)
  if (!file.startsWith(OUT_DIR + sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end()
    return
  }
  const mime = MIME.get(extname(file))
  if (!mime) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': 'no-store',
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(readFileSync(file))
}

let server
let scheme = 'http'
if (LAN) {
  if (!existsSync(CERT_PATH) || !existsSync(KEY_PATH)) {
    console.error('LAN mode requires a trusted local TLS cert & key for WebGPU secure context.')
    console.error(`Expected:\n  cert: ${CERT_PATH}\n  key:  ${KEY_PATH}`)
    console.error('Or set AI_BENCH_CERT and AI_BENCH_KEY.')
    process.exit(1)
  }
  scheme = 'https'
  server = createHttpsServer({ cert: readFileSync(CERT_PATH), key: readFileSync(KEY_PATH) }, handler)
} else {
  server = createHttpServer(handler)
}

server.listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('MrBuck Phase 6 synthetic Gate 2 benchmark server ready (Ctrl-C to stop):')
  if (!LAN) {
    console.log(`  http://127.0.0.1:${PORT}/`)
    return
  }
  if (process.env.LAB_HOST) console.log(`  https://${process.env.LAB_HOST}:${PORT}/`)
  for (const list of Object.values(networkInterfaces())) {
    for (const addr of list ?? []) {
      if (addr.family === 'IPv4' && !addr.internal) console.log(`  ${scheme}://${addr.address}:${PORT}/`)
    }
  }
})
