import { PebblesThumb } from './art'
import type { BoardProps, GameDef } from './types'

// Pebbles (a mancala). 6 pits a side, 4 pebbles each. Scoop a pit and drop one
// pebble per pit going right, into your own store too (never theirs).
// Last one in your store: go again. Last one in an empty pit of yours: steal
// the pit across. When one side runs dry, the rest go to their owners.
// Index 0–5 = player 1's pits, 6 = their store, 7–12 = player 2's pits, 13 = store.
interface S {
  p: number[]
  last: number
  sown: number[]
  steal?: number
}
const store = (s: number) => (s === 0 ? 6 : 13)
const pitsOf = (s: number) => Array.from({ length: 6 }, (_, k) => (s === 0 ? k : 7 + k))

function sow(p0: number[], pit: number, side: number) {
  const p = [...p0]
  let n = p[pit]
  p[pit] = 0
  let i = pit
  const sown: number[] = []
  while (n > 0) {
    i = (i + 1) % 14
    if (i === store(1 - side)) continue
    p[i]++
    sown.push(i)
    n--
  }
  let steal: number | undefined
  const own = pitsOf(side)
  if (own.includes(i) && p[i] === 1 && p[12 - i] > 0) {
    steal = p[12 - i] + 1
    p[store(side)] += steal
    p[i] = 0
    p[12 - i] = 0
  }
  return { p, last: i, sown, steal, again: i === store(side) }
}

function Pit({ n, cls, onClick, disabled, label }: { n: number; cls: string; onClick?: () => void; disabled?: boolean; label: string }) {
  return (
    <button className={`pb-pit ${cls}`} disabled={disabled} onClick={onClick} aria-label={`${label}: ${n}`}>
      <span className="pb-stones">
        {Array.from({ length: Math.min(n, 14) }, (_, k) => (
          <i key={k} className={`pb-stone c${k % 6}`} style={{ ['--a' as string]: `${k * 137.5}deg`, ['--r' as string]: `${Math.min(1, Math.sqrt(k) / 3.6)}` }} />
        ))}
      </span>
      <b>{n}</b>
    </button>
  )
}

function Board({ state, players, me, canMove, mini, play }: BoardProps<S>) {
  const side = me === players[0] ? 0 : 1
  const them = 1 - side
  const go = (pit: number) => {
    if (!canMove || !state.p[pit]) return
    play((f) => {
      if (!pitsOf(side).includes(pit) || !f.p[pit]) return null
      const r = sow(f.p, pit, side)
      const p = r.p
      const other = players[0] === me ? players[1] : players[0]
      const emptyA = pitsOf(0).every((i) => !p[i])
      const emptyB = pitsOf(1).every((i) => !p[i])
      let winner: string | undefined
      if (emptyA || emptyB) {
        for (const s of [0, 1]) for (const i of pitsOf(s)) {
          p[store(s)] += p[i]
          p[i] = 0
        }
        const a = p[store(side)]
        const t = p[store(them)]
        winner = a > t ? me : t > a ? other : 'draw'
      }
      return {
        state: { p, last: r.last, sown: r.sown, steal: r.steal },
        turn: r.again && !winner ? me : other,
        winner,
        note: r.steal ? `stole ${r.steal} 😈` : r.again ? 'got another go' : 'sowed',
      }
    })
  }
  // My row along the bottom, left→right; theirs along the top, right→left.
  const mine = pitsOf(side)
  const theirs = pitsOf(them).slice().reverse()
  const cls = (i: number) => `${state.sown.includes(i) ? 'sown' : ''} ${state.last === i ? 'last' : ''}`
  return (
    <div className={`pb ${mini ? 'mini' : ''}`}>
      <div className="pb-board">
        <Pit n={state.p[store(them)]} cls={`store theirs ${cls(store(them))}`} disabled label="Their store" />
        <div className="pb-rows">
          <div className="pb-row">
            {theirs.map((i) => (
              <Pit key={i} n={state.p[i]} cls={`theirs ${cls(i)}`} disabled label="Their pit" />
            ))}
          </div>
          <div className="pb-row">
            {mine.map((i) => (
              <Pit key={i} n={state.p[i]} cls={`mine ${cls(i)} ${canMove && state.p[i] ? 'can' : ''}`} disabled={mini || !canMove || !state.p[i]} onClick={() => go(i)} label="Your pit" />
            ))}
          </div>
        </div>
        <Pit n={state.p[store(side)]} cls={`store mine ${cls(store(side))}`} disabled label="Your store" />
      </div>
      {!mini && <p className="pb-hint">{state.steal ? `Steal! ${state.steal} pebbles grabbed.` : canMove ? 'Tap one of your pits (bottom row). Pebbles travel right →' : ''}</p>}
    </div>
  )
}

export const Pebbles: GameDef<S> = {
  id: 'pebbles',
  name: 'Pebbles',
  emoji: '🪨',
  tagline: 'Sow, steal, fill your store',
  hue: 30,
  Thumb: PebblesThumb,
  howTo: [
    'Tap one of your pits (bottom row). Its pebbles get dropped one by one into the next pits, moving right and round.',
    'Your store (right) gets one as you pass. Their store gets skipped.',
    'Last pebble lands in your store? Go again.',
    'Last pebble lands in an empty pit of yours? You steal everything in the pit across.',
    'When a side is empty, the game ends. Biggest store wins.',
  ],
  init: (p) => ({ state: { p: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], last: -1, sown: [] }, turn: p[0] }),
  Board,
}
