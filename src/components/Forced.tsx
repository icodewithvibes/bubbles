// One-time Christmas takeover: everyone gets switched to the Christmas theme
// (once per device) and told about it. They can still change it afterwards.
import { useEffect } from 'react'

import { inCall } from '@/kit/call.js'
import { canBlowUp, newYearIsHere } from '@/lib/newyear'
import { applyTheme } from '@/themes'
import { closeModal, get, openModal } from '@/store'
import { openSettings } from './Dialogs'
import { maybeShowPatchNotes } from './WhatsNew'

const KEY = 'bubbles.forcedXmas2026'
const BOOM_KEY = 'bubbles.newYear2027'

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
      <div className="forced-tree">🎄</div>
      <h2>Welcome to the village</h2>
      <p>We’ve switched on the Christmas lights. You can change your theme any time in Settings.</p>
      <button className="btn primary forced-ok" onClick={closeModal}>
        Keep Christmas
      </button>
      <button
        className="link forced-change"
        onClick={() => {
          openSettings()
        }}
      >
        Choose another theme
      </button>
    </div>
  )
}

/** Returns true if it took over the screen (so What's new waits). */
export function maybeForceChristmas() {
  if (newYearIsHere()) return false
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

let exploding = false
/**
 * From December 25, the first time Bubbles is opened, the Christmas theme blows up
 * and leaves New Year's behind. Once per device; other themes are left alone.
 * Returns true if it took over the screen.
 */
export function maybeBlowUpChristmas() {
  if (exploding) return true
  const s = get()
  // Never over a call or something that's already open: next time instead.
  if (!canBlowUp() || document.hidden || !s.me || s.modal || inCall() || document.querySelector('.rec-bar, .upload-row')) return false
  try {
    if (localStorage.getItem(BOOM_KEY)) return false
    // A device that never had Christmas still gets to see it go.
    if (!localStorage.getItem(KEY)) {
      localStorage.setItem(KEY, '1')
      applyTheme('christmas')
    }
    if (get().appTheme !== 'christmas') {
      localStorage.setItem(BOOM_KEY, '1')
      return false
    }
  } catch {
    return false
  }
  exploding = true
  void Promise.all([import('./BlowUp'), new Promise((r) => setTimeout(r, 900))])
    .then(([m]) => m.blowUpChristmas(() => localStorage.setItem(BOOM_KEY, '1')))
    .catch((e) => console.warn('new year', e)) // offline without the file yet: next open
    .finally(() => (exploding = false))
  return true
}
