import { useMemo } from 'react'

import { FlipThumb } from './art'
import type { BoardProps, GameDef } from './types'

// Flip: 8×8 discs. Place a disc so it sandwiches a line of theirs; the whole
// line flips to your colour. No move? Your turn is skipped. Most discs wins.
const N = 8
interface S {
  b: number[]
  last: number
  flipped: number[]
  skipped?: boolean
}
const DIRS = [-9, -8, -7, -1, 1, 7, 8, 9]
const step = (i: number, d: number) => {
  const c = i % N
  const j = i + d
  if (j < 0 || j >= N * N) return -1
  if (Math.abs((j % N) - c) > 1) return -1
  return j
}
export function flips(b: number[], i: number, p: number) {
  if (b[i]) return []
  const o = 3 - p
  const out: number[] = []
  for (const d of DIRS) {
    const line: number[] = []
    let j = step(i, d)
    while (j >= 0 && b[j] === o) {
      line.push(j)
      j = step(j, d)
    }
    if (j >= 0 && b[j] === p && line.length) out.push(...line)
  }
  return out
}
const movesFor = (b: number[], p: number) => b.map((_, i) => i).filter((i) => flips(b, i, p).length)

function Board({ state, players, me, canMove, mini, play }: BoardProps<S>) {
  const mine = me === players[0] ? 1 : 2
  const moves = useMemo(() => (canMove ? movesFor(state.b, mine) : []), [state.b, canMove, mine])
  const count = (p: number) => state.b.filter((v) => v === p).length
  const go = (i: number) => {
    if (!canMove || !moves.includes(i)) return
    play((f) => {
      const fl = flips(f.b, i, mine)
      if (!fl.length) return null
      const b = [...f.b]
      b[i] = mine
      fl.forEach((j) => (b[j] = mine))
      const other = players[0] === me ? players[1] : players[0]
      const theirs = movesFor(b, 3 - mine).length
      const mineNext = movesFor(b, mine).length
      const over = !theirs && !mineNext
      const a = b.filter((v) => v === mine).length
      const t = b.filter((v) => v === 3 - mine).length
      return {
        state: { b, last: i, flipped: fl, skipped: !over && !theirs },
        turn: over ? other : theirs ? other : me,
        winner: over ? (a > t ? me : t > a ? other : 'draw') : undefined,
        note: fl.length >= 5 ? `flipped ${fl.length} 😮` : `flipped ${fl.length}`,
      }
    })
  }
  return (
    <div className={`flip ${mini ? 'mini' : ''}`}>
      {!mini && (
        <div className="flip-count">
          <span className="p1">
            <i className="flip-disc p1" /> {count(1)}
          </span>
          {state.skipped && <em>{canMove ? 'They had no moves. Go again!' : 'You had no moves. Skipped.'}</em>}
          <span className="p2">
            {count(2)} <i className="flip-disc p2" />
          </span>
        </div>
      )}
      <div className="flip-board">
        {state.b.map((v, i) => (
          <button key={i} className={`flip-sq ${moves.includes(i) ? 'can' : ''} ${state.last === i ? 'last' : ''}`} disabled={mini || !moves.includes(i)} onClick={() => go(i)} aria-label={v ? (v === 1 ? 'Dark' : 'Light') : 'Empty'}>
            {v ? <i key={`${v}-${state.flipped.includes(i)}`} className={`flip-disc p${v} ${state.flipped.includes(i) ? 'turn' : ''} ${state.last === i ? 'drop' : ''}`} style={{ ['--d' as string]: `${(state.flipped.indexOf(i) + 1) * 60}ms` }} /> : null}
          </button>
        ))}
      </div>
    </div>
  )
}

export const Flip: GameDef<S> = {
  id: 'flip',
  name: 'Flip',
  emoji: '⚪',
  tagline: 'Sandwich their discs, flip them',
  hue: 155,
  Thumb: FlipThumb,
  howTo: [
    'Place a disc so a straight line of their discs sits between it and one of yours.',
    'That whole line flips to your colour. Lines in every direction count.',
    "If you can't move, your turn is skipped.",
    'When nobody can move, the most discs wins.',
  ],
  init: (p) => {
    const b = Array(N * N).fill(0)
    b[27] = 2
    b[36] = 2
    b[28] = 1
    b[35] = 1
    return { state: { b, last: -1, flipped: [] }, turn: p[0] }
  },
  Board,
}
