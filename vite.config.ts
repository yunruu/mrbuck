import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { localRuntime } from './vite.ai.ts'

export default defineConfig({
  plugins: [react(), localRuntime()],
  optimizeDeps: {
    include: ['papaparse', 'xlsx', 'pdfjs-dist'],
    exclude: ['libsodium-wrappers-sumo', 'libsodium-sumo'],
  },
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: false,
  },
  preview: {
    host: 'localhost',
    port: 4178,
    strictPort: false,
    headers: {
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' data: blob:; form-action 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    },
  },
  build: {
    outDir: 'dist/app',
    emptyOutDir: true,
    target: 'es2023',
  },
})
