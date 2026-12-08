// One-time Christmas takeover: everyone gets switched to the Christmas theme
// (once per device) and told about it. They can still change it afterwards.
import { useEffect } from 'react'

import { applyTheme } from '@/themes'
import { closeModal, get, openModal } from '@/store'
import { openSettings } from './Dialogs'
import { maybeShowPatchNotes } from './WhatsNew'

const KEY = 'bubbles.forcedXmas2026'

function Forced() {
  // When this closes (button, Esc or backdrop), let What's new have its turn.
  useEffect(() => () => void setTimeout(maybeShowPatchNotes, 400), [])
  return (
    <div className="forced" role="dialog" aria-modal="true">
      <div className="forced-flakes" aria-hidden>
        {Array.from({ length: 18 }, (_, i) => (
          <span key={i} style={{ left: `${(i * 53) % 100}%`, animationDelay: `${(i % 6) * 0.4}s`, animationDuration: `${3 + (i % 4)}s` }}>
            ❄
          </span>
        ))}
      </div>
      <div className="forced-stamp">FORCED</div>
      <div className="forced-tree">🎄</div>
      <h2>You've been forced!</h2>
      <p>Everyone's on the Christmas theme now. Ho ho ho. 🎅</p>
      <button className="btn primary forced-ok" onClick={closeModal}>
        Okay fine 🙄🎁
      </button>
      <button
        className="link forced-change"
        onClick={() => {
          openSettings()
        }}
      >
        I'm a Grinch, change it
      </button>
    </div>
  )
}

/** Returns true if it took over the screen (so What's new waits). */
export function maybeForceChristmas() {
  try {
    if (localStorage.getItem(KEY)) return false
    localStorage.setItem(KEY, '1')
  } catch {
    return false
  }
  if (!get().me) return false
  applyTheme('christmas')
  openModal(<Forced />)
  return true
}
