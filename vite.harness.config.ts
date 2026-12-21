import { defineConfig } from 'vite'

export default defineConfig({
  root: 'src/test-harness',
  optimizeDeps: {
    exclude: ['libsodium-wrappers-sumo', 'libsodium-sumo'],
  },
  server: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: false,
  },
  build: {
    outDir: '../../dist/phase2-harness',
    emptyOutDir: true,
    target: 'es2023',
  },
})
