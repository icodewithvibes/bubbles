// Heartbeats: little "I miss you" taps you can send someone in a DM even when
// they're away. They pile up and greet them with an animation the next time
// they open Bubbles. Stored in chats/{chatId}/beats/{senderUid}:
//   { to, count (all time), pending: {kind: n}, since, last, note, seen }
import { deleteField, doc, increment, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { useEffect } from 'react'
import { create } from 'zustand'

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
}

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
  await setDoc(ref(chatId, me), data, { merge: true })
}

/** They opened the popup: clear what was waiting (the all-time count stays). */
export async function markBeatsSeen(chatId: string, from: string, d: BeatDoc) {
  useBeats.setState((s) => ({ dismissed: { ...s.dismissed, [chatId]: d.count } }))
  await updateDoc(ref(chatId, from), { seen: d.count, pending: {}, note: deleteField(), fx: deleteField(), log: [], away: 0, seenAt: serverTimestamp() })
}

/** Keep one listener per DM for each direction. Mounted once in the app shell. */
export function useBeatsWatcher() {
  const chats = useStore((s) => s.chats)
  const uid = useStore((s) => s.uid)
  const dmKey = Object.values(chats)
    .filter((c) => c.type === 'dm')
    .map((c) => c.id)
    .sort()
    .join(',')
  useEffect(() => {
    if (!uid || !dmKey) return
    const stops = dmKey.split(',').flatMap((id) => {
      const c = get().chats[id]
      if (!c) return []
      const other = otherMember(c)
      return [
        onSnapshot(
          ref(id, other),
          (s) => useBeats.setState((st) => ({ incoming: { ...st.incoming, [id]: s.exists() ? (s.data() as BeatDoc) : null } })),
          () => {},
        ),
        onSnapshot(
          ref(id, uid),
          (s) => !queue.has(id) && useBeats.setState((st) => ({ outgoing: { ...st.outgoing, [id]: s.exists() ? (s.data() as BeatDoc) : null } })),
          () => {},
        ),
      ]
    })
    return () => stops.forEach((f) => f())
  }, [uid, dmKey])
}
