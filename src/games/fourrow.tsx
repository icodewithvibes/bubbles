import { useEffect, useState } from 'react'

import { FourThumb } from './art'
import type { BoardProps, GameDef } from './types'

const W = 7
const H = 6
interface S {
  /** Row-major from the top: 0 empty, 1 first player, 2 second. */
  b: number[]
  last: number
}

function winCells(b: number[]): number[] | null {
  const at = (r: number, c: number) => (r >= 0 && r < H && c >= 0 && c < W ? b[r * W + c] : 0)
  for (let r = 0; r < H; r++)
    for (let c = 0; c < W; c++) {
      const v = at(r, c)
      if (!v) continue
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const cells = [0, 1, 2, 3].map((k) => [r + dr * k, c + dc * k])
        if (cells.every(([rr, cc]) => at(rr, cc) === v)) return cells.map(([rr, cc]) => rr * W + cc)
      }
    }
  return null
}
const dropRow = (b: number[], col: number) => {
  for (let r = H - 1; r >= 0; r--) if (!b[r * W + col]) return r
  return -1
}

function Board({ state, players, me, canMove, mini, play }: BoardProps<S>) {
  const mine = me === players[0] ? 1 : 2
  const win = winCells(state.b)
  const [hover, setHover] = useState(3)
  const drop = (col: number) => {
    if (!canMove || dropRow(state.b, col) < 0) return
    play((f) => {
      const r = dropRow(f.b, col)
      if (r < 0) return null
      const b = [...f.b]
      b[r * W + col] = mine
      const other = players[0] === me ? players[1] : players[0]
      return { state: { b, last: r * W + col }, turn: other, winner: winCells(b) ? me : b.every(Boolean) ? 'draw' : undefined }
    })
  }
  // Keyboard: ← → to aim, Enter/Space/↓ to drop, or 1–7 directly.
  useEffect(() => {
    if (mini) return
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return
      const n = Number(e.key)
      if (n >= 1 && n <= W) drop(n - 1)
      else if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, h - 1))
      else if (e.key === 'ArrowRight') setHover((h) => Math.min(W - 1, h + 1))
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault()
        drop(hover)
      }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  })
  return (
    <div className={`c4 ${mini ? 'mini' : ''}`} style={{ ['--cols' as string]: W }}>
      {!mini && (
        <div className="c4-aim">
          {Array.from({ length: W }, (_, c) => (
            <span key={c} className={`c4-ghost p${mine} ${canMove && hover === c ? 'on' : ''}`} />
          ))}
        </div>
      )}
      <div className="c4-grid">
        {Array.from({ length: W }, (_, c) => (
          <button
            key={c}
            className="c4-col"
            disabled={mini || !canMove || dropRow(state.b, c) < 0}
            onMouseEnter={() => setHover(c)}
            onFocus={() => setHover(c)}
            onClick={() => drop(c)}
            aria-label={`Drop in column ${c + 1}`}
          >
            {Array.from({ length: H }, (_, r) => {
              const i = r * W + c
              const v = state.b[i]
              return (
                <span key={r} className="c4-hole">
                  {v ? <i className={`c4-disc p${v} ${state.last === i ? 'drop' : ''} ${win?.includes(i) ? 'win' : ''}`} style={{ ['--r' as string]: r + 1 }} /> : null}
                </span>
              )
            })}
          </button>
        ))}
      </div>
    </div>
  )
}

export const FourRow: GameDef<S> = {
  id: 'four',
  name: 'Four in a Row',
  emoji: '🔴',
  tagline: 'Drop discs, line up four',
  hue: 350,
  Thumb: FourThumb,
  howTo: ['Drop a disc into a column. It falls to the lowest free spot.', 'Line up four of yours across, down or diagonally to win.', 'Block their lines before they get there.', 'Keyboard: 1–7, or ← → and Enter.'],
  init: (p) => ({ state: { b: Array(W * H).fill(0), last: -1 }, turn: p[0] }),
  Board,
}
