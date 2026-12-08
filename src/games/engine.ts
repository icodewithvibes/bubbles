// Turn-based games stored in chats/{chatId}/games/{gameId}. Every move is a
// transaction (so two quick moves can't clobber each other) and posts a small
// game card in the chat, which is what notifies the other player, like iMessage.
import { collection, doc, onSnapshot, runTransaction, serverTimestamp, setDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'

import { db } from '@/lib/firebase'
import type { Chat } from '@/lib/types'
import { postMessage } from '@/services/session'
import { get, toast } from '@/store'
import { GAMES } from './registry'
import type { GameDoc, Next } from './types'

const gameRef = (chatId: string, id: string) => doc(db, 'chats', chatId, 'games', id)

export async function startGame(c: Chat, kind: string, opponent: string) {
  const def = GAMES[kind]
  const me = get().uid!
  const players: [string, string] = [me, opponent]
  const { state, turn } = def.init(players)
  const ref = doc(collection(db, 'chats', c.id, 'games'))
  await setDoc(ref, {
    kind,
    players,
    state: JSON.stringify(state),
    turn,
    status: 'playing',
    winner: null,
    moves: 0,
    by: me,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  await postMessage(c, { game: { id: ref.id, kind, note: 'started a game' }, label: `🎮 ${def.name}` })
  return ref.id
}

export async function playMove<S>(c: Chat, gameId: string, update: (fresh: S) => Next<S> | null) {
  const me = get().uid!
  let outcome: Next<S> | null = null
  let kind = ''
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(gameRef(c.id, gameId))
      if (!snap.exists()) throw new Error('That game is gone')
      const g = snap.data() as GameDoc
      kind = g.kind
      if (g.status !== 'playing') throw new Error('That game is over')
      if (g.turn !== me && g.turn !== '*') throw new Error("It's not your turn")
      outcome = update(JSON.parse(g.state) as S)
      if (!outcome) return
      tx.update(gameRef(c.id, gameId), {
        state: JSON.stringify(outcome.state),
        turn: outcome.winner ? '' : outcome.turn,
        status: outcome.winner ? 'done' : 'playing',
        winner: outcome.winner ?? null,
        moves: g.moves + 1,
        by: me,
        updatedAt: serverTimestamp(),
      })
    })
  } catch (e) {
    toast((e as Error).message || "Couldn't make that move", 'error')
    return
  }
  const o = outcome as Next<S> | null
  if (!o || (o.quiet && !o.winner)) return
  const note = o.winner === 'draw' ? "it's a draw" : o.winner === me ? 'won 🎉' : o.winner ? 'lost' : o.note || 'played'
  await postMessage(c, { game: { id: gameId, kind, note }, label: `🎮 ${GAMES[kind]?.name ?? 'Game'}: ${note}` })
}

// One live listener per game, shared by every card and the board showing it.
const cache = new Map<string, { doc: GameDoc | null; subs: Set<(d: GameDoc | null) => void>; stop: () => void }>()

export function useGame(chatId: string, gameId: string): GameDoc | null | undefined {
  const key = `${chatId}/${gameId}`
  const [g, setG] = useState<GameDoc | null | undefined>(() => cache.get(key)?.doc ?? undefined)
  useEffect(() => {
    let entry = cache.get(key)
    if (!entry) {
      const e = { doc: null as GameDoc | null, subs: new Set<(d: GameDoc | null) => void>(), stop: () => {} }
      e.stop = onSnapshot(
        gameRef(chatId, gameId),
        (s) => {
          e.doc = s.exists() ? ({ id: s.id, ...s.data() } as GameDoc) : null
          e.subs.forEach((f) => f(e.doc))
        },
        () => e.subs.forEach((f) => f(null)),
      )
      cache.set(key, e)
      entry = e
    }
    const sub = (d: GameDoc | null) => setG(d)
    entry.subs.add(sub)
    if (entry.doc) setG(entry.doc)
    return () => {
      entry!.subs.delete(sub)
      // Keep the listener a little while: the card and the board hand off often.
      setTimeout(() => {
        const cur = cache.get(key)
        if (cur && !cur.subs.size) {
          cur.stop()
          cache.delete(key)
        }
      }, 30e3)
    }
  }, [key, chatId, gameId])
  return g
}
