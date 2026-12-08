import { PAIR_ICONS, PairsThumb } from './art'
import type { BoardProps, GameDef } from './types'

// Pairs: 16 face-down cards, 8 matching pairs. Flip two. A match is yours and
// you go again; a miss shows both cards to everyone, then it's their turn.
interface S {
  deck: string[]
  /** card index → who matched it */
  gone: Record<number, string>
  /** first card flipped this turn */
  open: number[]
  /** last missed pair, shown face up until the next flip */
  peek: number[]
}
const KEYS = Object.keys(PAIR_ICONS)

function Board({ state, players, me, canMove, mini, play }: BoardProps<S>) {
  const other = players[0] === me ? players[1] : players[0]
  const score = (u: string) => Object.values(state.gone).filter((v) => v === u).length / 2
  const flip = (i: number) => {
    if (!canMove || state.gone[i] || state.open.includes(i)) return
    play((f) => {
      if (f.gone[i] || f.open.includes(i)) return null
      if (!f.open.length) return { state: { ...f, open: [i], peek: [] }, turn: me, quiet: true }
      const a = f.open[0]
      if (f.deck[a] === f.deck[i]) {
        const gone = { ...f.gone, [a]: me, [i]: me }
        const done = Object.keys(gone).length === f.deck.length
        const mine = Object.values(gone).filter((v) => v === me).length
        const theirs = Object.values(gone).length - mine
        return {
          state: { ...f, gone, open: [], peek: [] },
          turn: me,
          winner: done ? (mine > theirs ? me : theirs > mine ? other : 'draw') : undefined,
          note: 'found a pair ✨',
          quiet: !done,
        }
      }
      return { state: { ...f, open: [], peek: [a, i] }, turn: other, note: 'missed a pair' }
    })
  }
  return (
    <div className={`pairs ${mini ? 'mini' : ''}`}>
      {!mini && (
        <div className="pairs-score">
          <span className={players[0] === me ? 'me' : ''}>{score(players[0])}</span>
          <small>pairs</small>
          <span className={players[1] === me ? 'me' : ''}>{score(players[1])}</span>
        </div>
      )}
      <div className="pairs-grid">
        {state.deck.map((k, i) => {
          const up = !!state.gone[i] || state.open.includes(i) || state.peek.includes(i)
          const ic = PAIR_ICONS[k]
          return (
            <button
              key={i}
              className={`pairs-card ${up ? 'up' : ''} ${state.gone[i] ? (state.gone[i] === players[0] ? 'got p1' : 'got p2') : ''} ${state.peek.includes(i) ? 'miss' : ''}`}
              disabled={mini || !canMove || up}
              onClick={() => flip(i)}
              aria-label={up ? k : 'Face-down card'}
              style={{ ['--c' as string]: ic.c }}
            >
              <span className="pc-inner">
                <span className="pc-back">
                  <svg viewBox="0 0 40 40">
                    <path d="M20 9l6 11-6 11-6-11z" fill="#ff9fe2" opacity=".85" />
                    <circle cx="20" cy="20" r="15" fill="none" stroke="#fff" strokeOpacity=".35" strokeDasharray="2 3" />
                  </svg>
                </span>
                <span className="pc-face">
                  <svg viewBox="0 0 40 40">{ic.node}</svg>
                </span>
              </span>
            </button>
          )
        })}
      </div>
      {!mini && <p className="pairs-hint">{canMove ? (state.open.length ? 'Now find its twin…' : 'Flip a card') : state.peek.length ? 'Remember those two 👀' : ''}</p>}
    </div>
  )
}

export const Pairs: GameDef<S> = {
  id: 'pairs',
  name: 'Pairs',
  emoji: '🃏',
  tagline: 'Memory match, steal their misses',
  hue: 300,
  Thumb: PairsThumb,
  howTo: [
    'Flip two cards. If they match, the pair is yours and you go again.',
    'If they miss, both of you see the two cards, then it’s their turn.',
    'Remember what they flipped: their misses are your free pairs.',
    'Most pairs when the board is clear wins.',
  ],
  init: (p) => {
    const deck = [...KEYS, ...KEYS]
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[deck[i], deck[j]] = [deck[j], deck[i]]
    }
    return { state: { deck, gone: {}, open: [], peek: [] }, turn: p[0] }
  },
  Board,
}
