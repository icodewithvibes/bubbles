import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// A unique id per build. The app knows its own id; version.json says what's
// deployed. When they differ, open tabs reload into the new version.
const BUILD_ID = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const versionFile = (): Plugin => ({
  name: 'bubbles-version',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID, at: new Date().toISOString() }) })
  },
})

// Served from https://icodewithvibes.github.io/bubbles/, so every asset lives under /bubbles/.
export default defineConfig({
  base: '/bubbles/',
  plugins: [react(), tailwindcss(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        // Firebase and the Whisper runtime are big and rarely change: own chunks so app updates stay small.
        manualChunks: (id: string) => (id.includes('node_modules/@firebase/') || id.includes('node_modules/firebase/') ? 'firebase' : undefined),
      },
    },
  },
  worker: { format: 'es' },
})
