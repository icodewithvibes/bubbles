import { DotsThumb } from './art'
import type { BoardProps, GameDef } from './types'

const N = 4 // boxes per side (5×5 dots)
interface S {
  /** Horizontal lines: (N+1) rows × N. Vertical: N rows × (N+1). 0 = not drawn, else 1/2 = who drew it. */
  h: number[]
  v: number[]
  /** Box owners, N×N: 0 none, 1/2 player. */
  box: number[]
  last: string
}

const hIdx = (r: number, c: number) => r * N + c
const vIdx = (r: number, c: number) => r * (N + 1) + c
const closed = (s: S, r: number, c: number) => !!(s.h[hIdx(r, c)] && s.h[hIdx(r + 1, c)] && s.v[vIdx(r, c)] && s.v[vIdx(r, c + 1)])

function Board({ state, players, me, canMove, mini, play }: BoardProps<S>) {
  const mine = me === players[0] ? 1 : 2
  const G = 60 // grid spacing in SVG units
  const P = 14
  const size = N * G + P * 2
  const draw = (kind: 'h' | 'v', i: number) => {
    if (!canMove || state[kind][i]) return
    play((f) => {
      if (f[kind][i]) return null
      const s: S = { h: [...f.h], v: [...f.v], box: [...f.box], last: `${kind}${i}` }
      s[kind][i] = mine
      let got = 0
      for (let r = 0; r < N; r++)
        for (let c = 0; c < N; c++)
          if (!s.box[r * N + c] && closed(s, r, c)) {
            s.box[r * N + c] = mine
            got++
          }
      const other = players[0] === me ? players[1] : players[0]
      const done = s.box.every(Boolean)
      const a = s.box.filter((x) => x === 1).length
      const b = s.box.filter((x) => x === 2).length
      const winner = done ? (a === b ? 'draw' : a > b ? players[0] : players[1]) : undefined
      // Closing a box earns another turn.
      return { state: s, turn: got ? me : other, winner, note: got ? `took ${got > 1 ? `${got} boxes` : 'a box'}` : 'drew a line' }
    })
  }
  const score = [1, 2].map((p) => state.box.filter((x) => x === p).length)
  return (
    <div className={`dots ${mini ? 'mini' : ''}`}>
      {!mini && (
        <div className="dots-score">
          <span className="p1">{score[0]}</span>
          <span className="p2">{score[1]}</span>
        </div>
      )}
      <svg viewBox={`0 0 ${size} ${size}`} className="dots-svg">
        {state.box.map((o, i) =>
          o ? <rect key={`b${i}`} className={`dots-box p${o}`} x={P + (i % N) * G + 4} y={P + Math.floor(i / N) * G + 4} width={G - 8} height={G - 8} rx="8" /> : null,
        )}
        {state.h.map((o, i) => {
          const r = Math.floor(i / N)
          const c = i % N
          const x = P + c * G
          const y = P + r * G
          return (
            <g key={`h${i}`} className={`dots-line ${o ? `on p${o}` : ''} ${state.last === `h${i}` ? 'last' : ''}`} onClick={() => !mini && draw('h', i)}>
              <rect className="hit" x={x + 8} y={y - 12} width={G - 16} height={24} />
              <line x1={x + 8} y1={y} x2={x + G - 8} y2={y} />
            </g>
          )
        })}
        {state.v.map((o, i) => {
          const r = Math.floor(i / (N + 1))
          const c = i % (N + 1)
          const x = P + c * G
          const y = P + r * G
          return (
            <g key={`v${i}`} className={`dots-line ${o ? `on p${o}` : ''} ${state.last === `v${i}` ? 'last' : ''}`} onClick={() => !mini && draw('v', i)}>
              <rect className="hit" x={x - 12} y={y + 8} width={24} height={G - 16} />
              <line x1={x} y1={y + 8} x2={x} y2={y + G - 8} />
            </g>
          )
        })}
        {Array.from({ length: (N + 1) * (N + 1) }, (_, i) => (
          <circle key={`d${i}`} className="dots-dot" cx={P + (i % (N + 1)) * G} cy={P + Math.floor(i / (N + 1)) * G} r="5" />
        ))}
      </svg>
      {!mini && <p className={`dots-hint ${canMove ? '' : 'wait'}`}>{canMove ? 'Tap between two dots. Close a box to go again.' : ''}</p>}
    </div>
  )
}

export const DotsBoxes: GameDef<S> = {
  id: 'dots',
  name: 'Dots & Boxes',
  emoji: '🟦',
  tagline: 'Close boxes, steal the board',
  hue: 265,
  Thumb: DotsThumb,
  howTo: ['Take turns drawing one line between two dots.', 'Close the fourth side of a box and it’s yours, plus you go again.', 'Careful: drawing a box’s third side hands it to them.', 'Most boxes when the grid is full wins.'],
  init: (p) => ({ state: { h: Array((N + 1) * N).fill(0), v: Array(N * (N + 1)).fill(0), box: Array(N * N).fill(0), last: '' }, turn: p[0] }),
  Board,
}
