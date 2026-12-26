// Dates for the Christmas → New Year's switch. Everything uses the device's own clock.

/** The first day Christmas blows up, and the day it stops being worth showing. */
const FROM = new Date(2026, 11, 25)
const UNTIL = new Date(2027, 1, 1)

export const newYearIsHere = (now = new Date()) => now >= FROM
export const canBlowUp = (now = new Date()) => now >= FROM && now < UNTIL

// Resolve the seasonal switch before React mounts a background. Opening a
// chat should never load both scenes, shake the UI or intercept the first tap.
export function startupTheme(storage: Pick<Storage, 'getItem' | 'setItem'>, now = new Date()) {
  const theme = storage.getItem('bubbles.appTheme')
  if (!canBlowUp(now) || storage.getItem('bubbles.newYear2027')) return theme ?? 'default'
  const next = theme === 'christmas' || (!theme && !storage.getItem('bubbles.forcedXmas2026')) ? 'newyear' : theme
  try {
    if (next !== theme && next) storage.setItem('bubbles.appTheme', next)
    storage.setItem('bubbles.newYear2027', '1')
  } catch {
    // A read-only device can still use the chosen theme.
  }
  return next ?? 'default'
}

export interface Countdown {
  /** The year in lights. */
  year: number
  /** Under the year: "6 DAYS", "03:12:45", "HAPPY NEW YEAR". */
  label: string
  /** Seconds to midnight, 0 once it's here. */
  left: number
  /** New Year's Eve and New Year's Day get a lot more fireworks. */
  party: boolean
}

export function countdown(now = new Date()): Countdown {
  if (now.getMonth() === 0) return { year: now.getFullYear(), label: 'HAPPY NEW YEAR', left: 0, party: now.getDate() === 1 }
  const year = now.getFullYear() + 1
  const left = Math.ceil((+new Date(year, 0, 1) - +now) / 1000)
  // Whole calendar days, so the 25th always says 7 whatever the time.
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = Math.round((+new Date(year, 0, 1) - +today) / 864e5)
  if (days > 1) return { year, label: `${days} DAYS`, left, party: false }
  const two = (n: number) => String(n).padStart(2, '0')
  return { year, label: `${two(Math.floor(left / 3600))}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`, left, party: true }
}

export function newYearTagline(now = new Date()) {
  const c = countdown(now)
  if (!c.left) return `Happy New Year! 🎆`
  return c.party ? 'Tonight’s the night 🎆' : `${c.label.toLowerCase()} till ${c.year} 🎆`
}
