// Heartbeats: little "I miss you" taps you can send someone in a DM even when
// they're away. They pile up and greet them with an animation the next time
// they open Bubbles. Stored in chats/{chatId}/beats/{senderUid}:
//   { to, count (all time), pending: {kind: n}, since, last, note, seen }
import { deleteField, doc, increment, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { useEffect } from 'react'
import { create } from 'zustand'

import { ms } from '@/kit/util.js'

import { db } from '@/lib/firebase'
import { otherMember, presenceOf } from '@/lib/select'
import type { Chat } from '@/lib/types'
import { get, useStore } from '@/store'

export type BeatKind = 'miss' | 'hug' | 'kiss' | 'think' | 'night'
/** 'night' is retired (kept so older heartbeats still count). */
export const BEATS: { id: BeatKind; emoji: string; label: string; verb: string; one: string; many: string }[] = [
  { id: 'miss', emoji: '💗', label: 'Miss you', verb: 'missed you', one: 'miss you', many: 'miss yous' },
  { id: 'hug', emoji: '🤗', label: 'Hug', verb: 'hugged you', one: 'hug', many: 'hugs' },
  { id: 'kiss', emoji: '😘', label: 'Kiss', verb: 'kissed you', one: 'kiss', many: 'kisses' },
  { id: 'think', emoji: '💭', label: 'Thinking of you', verb: 'thought of you', one: 'thinking of you', many: 'thinking of yous' },
]

export interface BeatDoc {
  to: string
  count: number
  pending?: Partial<Record<BeatKind, number>>
  since?: unknown
  last?: unknown
  note?: string
  seen?: number
  /** How many of the waiting taps arrived while they were away (offline or idle). */
  away?: number
  /** When each waiting tap was sent (newest 40), for the timeline. */
  log?: { t: number; k: BeatKind }[]
  /** When they last opened them. */
  seenAt?: unknown
  /** Which surprise animation the sender picked ("auto" = surprise me). */
  fx?: string
  /** Local day (YYYY-MM-DD) of their latest heartbeat, and how many days in a row they've sent one. */
  day?: string
  streak?: number
}

const dayKey = (t = Date.now()) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const today = () => dayKey()
const yesterday = () => dayKey(Date.now() - 864e5)

/** Days in a row you've BOTH sent heartbeats (0 if either of you broke it). */
export function sharedStreak(a?: BeatDoc | null, b?: BeatDoc | null) {
  const alive = (d?: BeatDoc | null) => !!d?.day && (d.day === today() || d.day === yesterday()) ? d.streak ?? 0 : 0
  return Math.min(alive(a), alive(b))
}
/** Has this doc's sender sent one today? */
export const sentToday = (d?: BeatDoc | null) => d?.day === today()

/** Did they send me one in the last 90 seconds? (We're thinking of each other at the same time.) */
export const theyJustSent = (d?: BeatDoc | null) => !!d?.last && Date.now() - ms(d.last as never) < 90e3

/** Is this person away right now (so taps will wait for them)? */
export const isAway = (uid: string) => presenceOf(uid) === 'offline' || presenceOf(uid) === 'idle'

/** Incoming (from them) and outgoing (from me) heartbeat docs, per DM chat id. */
export const useBeats = create<{ incoming: Record<string, BeatDoc | null>; outgoing: Record<string, BeatDoc | null>; dismissed: Record<string, number> }>(() => ({
  incoming: {},
  outgoing: {},
  dismissed: {},
}))

export const pendingTotal = (d?: BeatDoc | null) => Object.values(d?.pending ?? {}).reduce((a, b) => a + (b ?? 0), 0)

const ref = (chatId: string, from: string) => doc(db, 'chats', chatId, 'beats', from)

// Taps are batched so mashing the button is one write, not twenty.
interface Batch {
  c: Chat
  kinds: Partial<Record<BeatKind, number>>
  log: { t: number; k: BeatKind }[]
  away: number
  note?: string
  fx?: string
  t: ReturnType<typeof setTimeout>
}
const queue = new Map<string, Batch>()

export function sendBeat(c: Chat, kind: BeatKind, note?: string, fx?: string) {
  const q: Batch = queue.get(c.id) ?? { c, kinds: {}, log: [], away: 0, t: 0 as unknown as ReturnType<typeof setTimeout> }
  q.kinds[kind] = (q.kinds[kind] ?? 0) + 1
  q.log.push({ t: Date.now(), k: kind })
  if (isAway(otherMember(c))) q.away++
  if (note !== undefined) q.note = note
  if (fx) q.fx = fx
  clearTimeout(q.t)
  // Big bursts (holding the button) go out in chunks the rules allow.
  q.t = setTimeout(() => flush(c.id), note !== undefined || q.log.length >= 50 ? 0 : 700)
  queue.set(c.id, q)
  // Optimistic: show the new total right away.
  useBeats.setState((s) => {
    const cur = s.outgoing[c.id] ?? { to: otherMember(c), count: 0 }
    return { outgoing: { ...s.outgoing, [c.id]: { ...cur, count: cur.count + 1, pending: { ...cur.pending, [kind]: (cur.pending?.[kind] ?? 0) + 1 } } } }
  })
}

async function flush(chatId: string) {
  const q = queue.get(chatId)
  if (!q) return
  queue.delete(chatId)
  const me = get().uid!
  const n = Object.values(q.kinds).reduce((a, b) => a + (b ?? 0), 0)
  const out = useBeats.getState().outgoing[chatId]
  const wasEmpty = !pendingTotal(out) || pendingTotal(out) === n
  const data: Record<string, unknown> = {
    log: [...(wasEmpty ? [] : (out?.log ?? [])), ...q.log].slice(-40),
    to: otherMember(q.c),
    count: increment(n),
    pending: Object.fromEntries(Object.entries(q.kinds).map(([k, v]) => [k, increment(v ?? 0)])),
    last: serverTimestamp(),
  }
  if (wasEmpty) data.since = serverTimestamp()
  if (q.away) data.away = increment(q.away)
  if (q.note !== undefined) data.note = q.note.slice(0, 120)
  if (q.fx) data.fx = q.fx.slice(0, 12)
  // Streak: one more day if yesterday was the last, same if today already, else start over.
  const t = today()
  if (out?.day !== t) {
    data.day = t
    data.streak = out?.day === yesterday() ? (out.streak ?? 0) + 1 : 1
  }
  await setDoc(ref(chatId, me), data, { merge: true })
}

/** Take back what's still waiting for them (the all-time count stays). */
export async function takeBackBeats(c: Chat) {
  const q = queue.get(c.id)
  if (q) {
    clearTimeout(q.t)
    queue.delete(c.id)
  }
  const me = get().uid!
  useBeats.setState((s) => ({ outgoing: { ...s.outgoing, [c.id]: s.outgoing[c.id] ? { ...s.outgoing[c.id]!, pending: {}, log: [], away: 0, note: undefined } : null } }))
  await updateDoc(ref(c.id, me), { pending: {}, note: deleteField(), log: [], away: 0, fx: deleteField() })
}

/** They opened the popup: clear what was waiting (the all-time count stays). */
export async function markBeatsSeen(chatId: string, from: string, d: BeatDoc) {
  useBeats.setState((s) => ({ dismissed: { ...s.dismissed, [chatId]: d.count } }))
  await updateDoc(ref(chatId, from), { seen: d.count, pending: {}, note: deleteField(), fx: deleteField(), log: [], away: 0, seenAt: serverTimestamp() })
}

/** Keep one listener per DM for each direction. Mounted once in the app shell. */
export function useBeatsWatcher() {
  const uid = useStore((s) => s.uid)
  useEffect(() => {
    if (!uid) return
    const stops = new Map<string, () => void>()
    const sync = (chats: Record<string, Chat>) => {
      for (const [id, stop] of stops) {
        if (chats[id]?.type === 'dm') continue
        stop()
        stops.delete(id)
      }
      for (const c of Object.values(chats)) {
        const { id } = c
        if (c.type !== 'dm' || stops.has(id)) continue
        const incoming = onSnapshot(
          ref(id, otherMember(c)),
          (s) => useBeats.setState((st) => ({ incoming: { ...st.incoming, [id]: s.exists() ? (s.data() as BeatDoc) : null } })),
          () => {},
        )
        const outgoing = onSnapshot(
          ref(id, uid),
          (s) => !queue.has(id) && useBeats.setState((st) => ({ outgoing: { ...st.outgoing, [id]: s.exists() ? (s.data() as BeatDoc) : null } })),
          () => {},
        )
        stops.set(id, () => {
          incoming()
          outgoing()
        })
      }
    }
    sync(get().chats)
    const unsubscribe = useStore.subscribe((state, prev) => {
      if (state.uid === uid && state.chats !== prev.chats) sync(state.chats)
    })
    return () => {
      unsubscribe()
      stops.forEach((stop) => stop())
      useBeats.setState({ incoming: {}, outgoing: {}, dismissed: {} })
    }
  }, [uid])
}
