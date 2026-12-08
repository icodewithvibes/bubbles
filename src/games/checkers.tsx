import { useState } from 'react'

import { CheckerPiece, CheckersThumb } from './art'
import type { BoardProps, GameDef } from './types'

// 8×8, row 0 at the top. First player is red ('r', starts at the bottom, moves up),
// second is black ('b', moves down). Capital letter = king. Captures are mandatory,
// and a piece that can keep jumping must (multi-jump keeps the turn).
interface S {
  b: string[]
  /** Square of the piece that must continue jumping, or -1. */
  chain: number
  last: [number, number] | null
}
interface Mv {
  from: number
  to: number
  cap: number
}

const side = (p: string) => p.toLowerCase()
const dirs = (p: string) => (p === p.toUpperCase() ? [-1, 1] : p === 'r' ? [-1] : [1])

function movesFor(b: string[], i: number): Mv[] {
  const p = b[i]
  if (!p) return []
  const r = Math.floor(i / 8)
  const c = i % 8
  const out: Mv[] = []
  for (const dr of dirs(p))
    for (const dc of [-1, 1]) {
      const r1 = r + dr
      const c1 = c + dc
      if (r1 < 0 || r1 > 7 || c1 < 0 || c1 > 7) continue
      const j = r1 * 8 + c1
      if (!b[j]) out.push({ from: i, to: j, cap: -1 })
      else if (side(b[j]) !== side(p)) {
        const r2 = r1 + dr
        const c2 = c1 + dc
        if (r2 >= 0 && r2 <= 7 && c2 >= 0 && c2 <= 7 && !b[r2 * 8 + c2]) out.push({ from: i, to: r2 * 8 + c2, cap: j })
      }
    }
  return out
}

function legal(b: string[], s: string, chain: number): Mv[] {
  const all = chain >= 0 ? movesFor(b, chain) : b.flatMap((p, i) => (p && side(p) === s ? movesFor(b, i) : []))
  const caps = all.filter((m) => m.cap >= 0)
  return chain >= 0 ? caps : caps.length ? caps : all
}

function initial(): string[] {
  return Array.from({ length: 64 }, (_, i) => {
    const r = Math.floor(i / 8)
    const dark = (r + (i % 8)) % 2 === 1
    return dark && r < 3 ? 'b' : dark && r > 4 ? 'r' : ''
  })
}

function Board({ state, players, me, canMove, mini, play }: BoardProps<S>) {
  const mySide = me === players[0] ? 'r' : 'b'
  const [sel, setSel] = useState<number | null>(null)
  const moves = canMove ? legal(state.b, mySide, state.chain) : []
  const from = state.chain >= 0 ? state.chain : sel
  const targets = from !== null ? moves.filter((m) => m.from === from) : []
  // Your pieces always at the bottom.
  const flip = mySide === 'b'
  const order = Array.from({ length: 64 }, (_, k) => (flip ? 63 - k : k))

  const tap = (i: number) => {
    if (mini || !canMove) return
    const t = targets.find((m) => m.to === i)
    if (t) {
      setSel(null)
      play((f) => {
        const ok = legal(f.b, mySide, f.chain).find((m) => m.from === t.from && m.to === t.to)
        if (!ok) return null
        const b = [...f.b]
        let piece = b[ok.from]
        b[ok.from] = ''
        if (ok.cap >= 0) b[ok.cap] = ''
        const row = Math.floor(ok.to / 8)
        const crowned = piece === 'r' && row === 0 ? 'R' : piece === 'b' && row === 7 ? 'B' : null
        if (crowned) piece = crowned
        b[ok.to] = piece
        const other = players[0] === me ? players[1] : players[0]
        const otherSide = mySide === 'r' ? 'b' : 'r'
        // Keep jumping with the same piece if it can (a new king's turn ends).
        const more = ok.cap >= 0 && !crowned && movesFor(b, ok.to).some((m) => m.cap >= 0)
        const theyCanMove = legal(b, otherSide, -1).length > 0
        return {
          state: { b, chain: more ? ok.to : -1, last: [ok.from, ok.to] },
          turn: more ? me : other,
          winner: !more && !theyCanMove ? me : undefined,
          note: crowned ? 'got a king 👑' : ok.cap >= 0 ? 'jumped a piece' : 'moved',
        }
      })
      return
    }
    if (state.b[i] && side(state.b[i]) === mySide && moves.some((m) => m.from === i) && state.chain < 0) setSel(i === sel ? null : i)
  }

  const count = (s: string) => state.b.filter((p) => p && side(p) === s).length
  return (
    <div className={`ck ${mini ? 'mini' : ''}`}>
      {!mini && (
        <div className="ck-count">
          <span className="r">● {count('r')}</span>
          <span className="b">● {count('b')}</span>
          {canMove && moves.some((m) => m.cap >= 0) && <em>You must jump!</em>}
        </div>
      )}
      <div className="ck-board">
        {order.map((i) => {
          const r = Math.floor(i / 8)
          const dark = (r + (i % 8)) % 2 === 1
          const p = state.b[i]
          const movable = canMove && moves.some((m) => m.from === i)
          return (
            <button
              key={i}
              className={`ck-sq ${dark ? 'dark' : ''} ${targets.some((m) => m.to === i) ? 'target' : ''} ${from === i ? 'sel' : ''} ${state.last?.includes(i) ? 'last' : ''}`}
              disabled={mini || !dark}
              onClick={() => tap(i)}
              aria-label={p ? `${side(p) === 'r' ? 'Red' : 'Black'}${p === p.toUpperCase() ? ' king' : ''}` : 'Empty square'}
            >
              {p && (
                <i className={`ck-pc ${movable ? 'can' : ''}`}>
                  <CheckerPiece side={side(p) as 'r' | 'b'} king={p === p.toUpperCase()} />
                </i>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export const Checkers: GameDef<S> = {
  id: 'checkers',
  name: 'Checkers',
  emoji: '⚫',
  tagline: 'Jump, chain, get a king',
  hue: 20,
  Thumb: CheckersThumb,
  howTo: ['Move diagonally forward onto dark squares.', 'Jump over their piece to take it. If you can jump, you must.', 'Keep jumping with the same piece while you can.', 'Reach the far side to get a king, which moves both ways.', 'Take all their pieces or leave them stuck to win.'],
  init: (p) => ({ state: { b: initial(), chain: -1, last: null }, turn: p[0] }),
  Board,
}
