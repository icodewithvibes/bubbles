import { useEffect } from 'react'

import { OMark, TttThumb, XMark } from './art'
import type { BoardProps, GameDef } from './types'

interface S {
  b: string[]
  last: number
}
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
]
export const winLine = (b: string[]) => LINES.find(([a, c, d]) => b[a] && b[a] === b[c] && b[a] === b[d])

function Board({ state, players, me, canMove, mini, play }: BoardProps<S>) {
  const mark = me === players[0] ? 'X' : 'O'
  const line = winLine(state.b)
  const go = (i: number) => {
    if (!canMove || state.b[i]) return
    play((f) => {
      if (f.b[i]) return null
      const b = [...f.b]
      b[i] = mark
      const won = winLine(b)
      const other = players[0] === me ? players[1] : players[0]
      return { state: { b, last: i }, turn: other, winner: won ? me : b.every(Boolean) ? 'draw' : undefined }
    })
  }
  // Chromebook keyboard: 1–9 like a phone keypad (top row is 1-3).
  useEffect(() => {
    if (mini) return
    const k = (e: KeyboardEvent) => {
      const n = Number(e.key)
      if (n >= 1 && n <= 9 && !(e.target as HTMLElement).closest('input, textarea')) go(n - 1)
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  })
  return (
    <div className={`ttt ${mini ? 'mini' : ''}`}>
      {state.b.map((v, i) => (
        <button
          key={i}
          className={`ttt-cell ${v ? `v-${v}` : ''} ${line?.includes(i) ? 'win' : ''} ${state.last === i ? 'last' : ''}`}
          disabled={mini || !canMove || !!v}
          onClick={() => go(i)}
          aria-label={v ? `${v} at ${i + 1}` : `Square ${i + 1}`}
        >
          {v === 'X' ? (
            <XMark />
          ) : v === 'O' ? (
            <OMark />
          ) : !mini && canMove ? (
            <small>{i + 1}</small>
          ) : null}
        </button>
      ))}
    </div>
  )
}

export const TicTacToe: GameDef<S> = {
  id: 'ttt',
  name: 'Tic-Tac-Toe',
  emoji: '❌',
  tagline: 'Three in a row wins',
  hue: 210,
  Thumb: TttThumb,
  howTo: ['Take turns placing your mark.', 'Three in a row (across, down or diagonal) wins.', 'Keyboard: keys 1–9 pick a square, like a phone keypad.'],
  init: (p) => ({ state: { b: Array(9).fill(''), last: -1 }, turn: p[0] }),
  Board,
}
