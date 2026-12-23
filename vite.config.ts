import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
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
  // Include every fingerprinted file, including lazy themes and workers, so
  // upgrades only evict files that no longer belong to the deployed app.
  writeBundle({ dir }) {
    if (!dir) return
    const files = readdirSync(path.join(dir, 'assets')).sort()
    const worker = readFileSync(path.resolve(__dirname, 'public/sw.js'), 'utf8')
    writeFileSync(path.join(dir, 'sw.js'), worker.replace('/* build files */ []', JSON.stringify(files)))
  },
})

// Dev server only: swap Firestore/Storage for thin wrappers whose writes turn into no-ops while
// agent safe mode is on (see src/dev/agent.ts). Builds never include this.
const agentSafe = (): Plugin => ({
  name: 'bubbles-agent-safe',
  apply: 'serve',
  enforce: 'pre',
  // Dev server only: __agent.slowStorage(ms) makes the sign-in database open `ms` late on the next
  // loads, like a slow Chromebook disk at startup. Runs before the app so Firebase sees it too.
  transformIndexHtml() {
    const code = `(() => {
  // Log each screen this load shows (boot, sign-in, finish-setup, app) for __agent.screens().
  const t0 = performance.now()
  const loads = JSON.parse(sessionStorage.getItem('bubbles.agentScreens') || '[]').slice(-5)
  const log = []
  loads.push(log)
  let last = ''
  const seen = () => {
    const now = document.getElementById('auth') ? 'sign-in' : document.getElementById('onboard') ? 'finish-setup' : document.querySelector('[data-agent=main]') ? 'app' : document.getElementById('boot') ? 'boot' : ''
    if (now && now !== last) { last = now; log.push(now + '@' + Math.round(performance.now() - t0) + 'ms'); sessionStorage.setItem('bubbles.agentScreens', JSON.stringify(loads)) }
  }
  new MutationObserver(seen).observe(document.documentElement, { childList: true, subtree: true })
  const ms = Number(sessionStorage.getItem('bubbles.agentSlowIdb') || 0)
  if (!ms) return
  // Slow for this many loads, then warm again (a real disk is fast once the database is open).
  const left = Number(sessionStorage.getItem('bubbles.agentSlowIdbLoads') || 1) - 1
  if (left > 0) sessionStorage.setItem('bubbles.agentSlowIdbLoads', String(left))
  else (sessionStorage.removeItem('bubbles.agentSlowIdb'), sessionStorage.removeItem('bubbles.agentSlowIdbLoads'))
  const open = IDBFactory.prototype.open
  IDBFactory.prototype.open = function (name, version) {
    if (name !== 'firebaseLocalStorageDb') return open.apply(this, arguments)
    const fake = new EventTarget()
    let real = null
    for (const k of ['result', 'error', 'transaction', 'readyState']) Object.defineProperty(fake, k, { get: () => (real ? real[k] : k === 'readyState' ? 'pending' : null) })
    setTimeout(() => {
      real = version === undefined ? open.call(indexedDB, name) : open.call(indexedDB, name, version)
      for (const t of ['upgradeneeded', 'success', 'error', 'blocked']) real.addEventListener(t, () => { const e = new Event(t); fake['on' + t]?.(e); fake.dispatchEvent(e) })
    }, ms)
    console.warn('[agent] sign-in storage opens ' + ms + ' ms late (slowStorage)')
    return fake
  }
})()`
    return [{ tag: 'script', children: code, injectTo: 'head-prepend' }]
  },
  resolveId(id, importer) {
    if (importer && importer.replace(/\\/g, '/').includes('/src/dev/safe-')) return null
    if (id === 'firebase/firestore') return path.resolve(__dirname, 'src/dev/safe-firestore.ts')
    if (id === 'firebase/storage') return path.resolve(__dirname, 'src/dev/safe-storage.ts')
    return null
  },
  // __agent.save(): POST JSON here and it lands in <temp>/bubbles-agent/<name>.json (never the repo).
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (!req.url?.includes('/__agent/save')) return next()
      if (req.method !== 'POST') return void ((res.statusCode = 405), res.end())
      const name = (new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? 'map').replace(/[^\w.-]/g, '_').slice(0, 60)
      let body = ''
      req.on('data', (d: Buffer) => (body += d))
      req.on('end', () => {
        const dir = path.join(tmpdir(), 'bubbles-agent')
        mkdirSync(dir, { recursive: true })
        const file = path.join(dir, name.endsWith('.json') ? name : `${name}.json`)
        writeFileSync(file, body)
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify({ file }))
      })
    })
  },
})

// Served from https://icodewithvibes.github.io/bubbles/, so every asset lives under /bubbles/.
export default defineConfig({
  base: '/bubbles/',
  plugins: [agentSafe(), react(), tailwindcss(), versionFile()],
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
