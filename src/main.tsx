import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource/vt323'
import './styles/legacy.css'
import './styles/whatsnew.css'
import './styles/themes.css'
import './styles/themes-more.css'
import './styles/effects.css'
import './styles/media.css'
import './styles/stickers.css'
import './styles/search.css'
import './styles/games.css'
import './styles/christmas.css'
import './styles/newyear.css'
import './styles/beats.css'
import './styles/location.css'
import './index.css'
import App from './App'
import { boot } from './services/session'
import { initialState } from './store'

// Match the boot screen to a seasonal switch before the first render.
if (initialState.appTheme === 'newyear') {
  document.documentElement.dataset.appTheme = 'newyear'
  document.documentElement.style.removeProperty('--accent')
}

// Dev only: the AI-agent helper (src/dev/agent.ts). Safe mode is decided before boot() so not even
// the first presence update leaves the browser. Production builds drop this whole block.
if (import.meta.env.DEV) {
  try {
    const g = globalThis as { __agentSafe?: boolean }
    if (navigator.webdriver || new URLSearchParams(location.search).has('agent') || sessionStorage.getItem('bubbles.agentSafe') === '1') g.__agentSafe = true
  } catch {
    /* private mode */
  }
  void import('./dev/agent')
}

boot()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
