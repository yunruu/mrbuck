import { rendezvous } from './src/test-harness/rendezvous.ts'
import { localRuntime } from './vite.ai.ts'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'src/test-harness',
  plugins: [localRuntime(),rendezvous()],
  optimizeDeps: {
    include: ['papaparse', 'xlsx', 'pdfjs-dist'],
    exclude: ['libsodium-wrappers-sumo', 'libsodium-sumo'],
  },
  server: {
    host: 'localhost',
    port: 4173,
    strictPort: false,
  },
  build: {
    outDir: '../../dist/phase2-harness',
    emptyOutDir: true,
    target: 'es2023',
  },
})
