// Per-device preferences that don't need the server: pinned conversations and
// unsent drafts. Stored in localStorage, so they survive reloads on this device.
import { create } from 'zustand'

const PINS = 'bubbles.pins'
const DRAFTS = 'bubbles.drafts'

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {
    /* private mode / full */
  }
}

interface Local {
  warmLights: boolean
  hideGrinch: boolean
  pins: string[]
  drafts: Record<string, string>
}
export const useLocal = create<Local>(() => ({
  warmLights: read('bubbles.warmLights', false),
  hideGrinch: read('bubbles.hideGrinch', false),
  pins: read<string[]>(PINS, []),
  drafts: read<Record<string, string>>(DRAFTS, {}),
}))

export function setHolidayOption(key: 'warmLights' | 'hideGrinch', value: boolean) {
  useLocal.setState({ [key]: value })
  write(`bubbles.${key}`, value)
}

export const isPinned = (chatId: string) => useLocal.getState().pins.includes(chatId)
export function togglePin(chatId: string) {
  const pins = useLocal.getState().pins
  const next = pins.includes(chatId) ? pins.filter((x) => x !== chatId) : [chatId, ...pins].slice(0, 9)
  useLocal.setState({ pins: next })
  write(PINS, next)
}

/** Write pending drafts now (before a reload). */
export function flushDrafts() {
  clearTimeout(draftTimer)
  write(DRAFTS, useLocal.getState().drafts)
}

export const draftFor = (chatId: string) => useLocal.getState().drafts[chatId] ?? ''
let draftTimer = 0
export function setDraft(chatId: string, text: string) {
  if (draftFor(chatId) === (text.trim() ? text.slice(0, 4000) : '')) return
  const drafts = { ...useLocal.getState().drafts }
  if (text.trim()) drafts[chatId] = text.slice(0, 4000)
  else delete drafts[chatId]
  useLocal.setState({ drafts })
  // Typing fires on every key; batch the disk write.
  clearTimeout(draftTimer)
  draftTimer = window.setTimeout(() => write(DRAFTS, useLocal.getState().drafts), 300)
}
