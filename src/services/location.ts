// Location sharing. A one-off share is a message with a position. A live share is the
// same message, and the sender's device keeps updating its position while Bubbles is
// open, until the time runs out or they tap Stop. Web apps (including the iPhone
// home-screen app) can't read location while closed, so friends see "Updated 5 min ago"
// until the sender opens Bubbles again.
import { doc, updateDoc } from 'firebase/firestore'
import { create } from 'zustand'
import { db } from '@/lib/firebase'
import type { Chat, LocationShare } from '@/lib/types'
import { get, toast } from '@/store'
import { newMessageId, postMessage } from './session'

const KEY = 'bubbles.liveLocations'
/** Write at most this often while moving… */
const MIN_GAP = 8_000
/** …and at least this often while standing still, so friends see it's still live. */
const KEEPALIVE = 60_000
/** Movement (meters) that's worth an update. */
const MOVE_M = 15

interface Saved {
  uid: string
  chatId: string
  msgId: string
  until: number
}
interface Tracker extends Saved {
  watch: number | null
  timer: ReturnType<typeof setTimeout> | null
  last: LocationShare | null
  sentAt: number
}

const trackers = new Map<string, Tracker>()

/** Live shares running on this device, by message id (for the "You're sharing" bar). */
export const useSharing = create<Record<string, { chatId: string; until: number }>>(() => ({}))
const publish = () =>
  useSharing.setState(Object.fromEntries([...trackers.values()].map((t) => [t.msgId, { chatId: t.chatId, until: t.until }])), true)

const ref = (chatId: string, msgId: string) => doc(db, 'chats', chatId, 'messages', msgId)

function loadSaved(): Saved[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]') as Saved[]
  } catch {
    return []
  }
}
function save() {
  try {
    const others = loadSaved().filter((s) => !trackers.has(s.msgId) && s.until > Date.now() && s.uid !== get().uid)
    localStorage.setItem(KEY, JSON.stringify([...others, ...[...trackers.values()].map(({ uid, chatId, msgId, until }) => ({ uid, chatId, msgId, until }))]))
  } catch {
    /* private mode */
  }
}

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

function explain(e: GeolocationPositionError | Error) {
  const code = (e as GeolocationPositionError).code
  if (code === 1)
    return isIOS()
      ? 'Location is off for Bubbles. On iPhone: Settings → Privacy & Security → Location Services → Safari Websites → While Using the App.'
      : 'Location is blocked. Allow it from the lock icon in the address bar.'
  if (code === 3) return "Couldn't find your location in time. Try again outside or near a window."
  return "Couldn't get your location."
}

function toShare(p: GeolocationPosition, live: boolean, until?: number): LocationShare {
  const s: LocationShare = {
    lat: Math.round(p.coords.latitude * 1e6) / 1e6,
    lng: Math.round(p.coords.longitude * 1e6) / 1e6,
    acc: Math.round(Math.min(p.coords.accuracy || 0, 100000)),
    live,
    at: Date.now(),
  }
  if (until) s.until = until
  return s
}

const here = () =>
  new Promise<GeolocationPosition>((ok, fail) => {
    if (!('geolocation' in navigator)) return fail(new Error('unsupported'))
    navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: true, timeout: 20_000, maximumAge: 15_000 })
  })

/** Meters between two points. */
export function distance(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(h))
}

/** Share where you are: `minutes` = 0 sends it once; otherwise it stays live that long. */
export async function shareLocation(c: Chat, minutes: number) {
  let pos: GeolocationPosition
  try {
    toast(minutes ? 'Finding you…' : 'Finding your location…')
    pos = await here()
  } catch (e) {
    toast(explain(e as GeolocationPositionError), 'error')
    return
  }
  const until = minutes ? Date.now() + minutes * 60_000 : undefined
  const location = toShare(pos, !!minutes, until)
  const id = newMessageId(c.id)
  // The text is what notifications, search and the chat list show; the bubble draws a map.
  const text = minutes ? '📍 Shared live location' : '📍 Shared a location'
  const ok = await postMessage(c, { id, location, text })
  if (!ok || !minutes) return
  track({ uid: get().uid!, chatId: c.id, msgId: id, until: until! }, location)
}

function track(s: Saved, first: LocationShare | null) {
  stopTracking(s.msgId)
  if (s.until <= Date.now()) return void finish(s, first)
  const t: Tracker = { ...s, watch: null, timer: null, last: first, sentAt: first ? Date.now() : 0 }
  trackers.set(s.msgId, t)
  t.timer = setTimeout(() => void stopSharing(s.msgId), Math.min(s.until - Date.now(), 2 ** 31 - 1))
  if ('geolocation' in navigator) {
    t.watch = navigator.geolocation.watchPosition(
      (p) => {
        const next = toShare(p, true, t.until)
        const now = Date.now()
        const moved = !t.last || distance(t.last, next) > Math.max(MOVE_M, (next.acc ?? 0) / 2)
        if (now - t.sentAt < MIN_GAP || (!moved && now - t.sentAt < KEEPALIVE)) return
        t.last = next
        t.sentAt = now
        updateDoc(ref(t.chatId, t.msgId), { location: next }).catch((e) => console.warn('live location', e))
      },
      (e) => console.warn('live location', e.message),
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 60_000 },
    )
  }
  save()
  publish()
}

/** Stop watching on this device without telling anyone (the message was unsent). */
export function stopTracking(msgId: string) {
  const t = trackers.get(msgId)
  if (!t) return
  if (t.watch != null) navigator.geolocation.clearWatch(t.watch)
  if (t.timer) clearTimeout(t.timer)
  trackers.delete(msgId)
  save()
  publish()
}

function finish(s: Saved, last: LocationShare | null) {
  const patch: Record<string, unknown> = { 'location.live': false, 'location.ended': true }
  if (last) Object.assign(patch, { 'location.lat': last.lat, 'location.lng': last.lng, 'location.at': last.at })
  return updateDoc(ref(s.chatId, s.msgId), patch).catch((e) => console.warn('end live location', e))
}

/** The sender stops a live share (or its time ran out). */
export async function stopSharing(msgId: string, chatId?: string) {
  const t = trackers.get(msgId)
  stopTracking(msgId)
  const cid = t?.chatId ?? chatId
  if (cid) await finish({ uid: get().uid ?? '', chatId: cid, msgId, until: 0 }, t?.last ?? null)
}

/** Signing out or a reload: stop the GPS but remember the shares, to pick them up again. */
export function pauseAllTracking() {
  for (const t of trackers.values()) {
    if (t.watch != null) navigator.geolocation.clearWatch(t.watch)
    if (t.timer) clearTimeout(t.timer)
  }
  trackers.clear()
  publish()
}

/** After sign-in: carry on with this person's live shares that haven't run out. */
export function resumeTracking(uid: string) {
  for (const s of loadSaved()) {
    if (s.uid !== uid) continue
    if (s.until > Date.now()) track(s, null)
    else void finish(s, null)
  }
  save()
}
