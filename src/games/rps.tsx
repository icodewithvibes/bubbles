import type * as React from 'react'
import { useEffect } from 'react'

import { PaperArt, RockArt, RpsThumb, ScissorsArt } from './art'
import type { BoardProps, GameDef } from './types'

// Rock Paper Scissors, first to 2. Both pick at the same time (turn '*'); a
// round resolves when the second pick lands. Picks stay hidden until then.
type Pick = 'r' | 'p' | 's'
interface S {
  picks: Record<string, Pick>
  score: Record<string, number>
  /** Last resolved round: each player's pick. */
  last: Record<string, Pick> | null
  round: number
}
const ICON: Record<Pick, string> = { r: '🪨', p: '📄', s: '✂️' }
const NAME: Record<Pick, string> = { r: 'Rock', p: 'Paper', s: 'Scissors' }
const ART: Record<Pick, (p: { w?: number }) => React.JSX.Element> = { r: RockArt, p: PaperArt, s: ScissorsArt }
const Art = ({ k }: { k: Pick }) => {
  const A = ART[k]
  return <A />
}
const beats = (a: Pick, b: Pick) => (a === 'r' && b === 's') || (a === 'p' && b === 'r') || (a === 's' && b === 'p')

function Board({ state, players, me, canMove, mini, play }: BoardProps<S>) {
  const them = players[0] === me ? players[1] : players[0]
  const picked = !!state.picks[me]
  const theyPicked = !!state.picks[them]
  const pick = (k: Pick) => {
    if (!canMove || picked) return
    play((f) => {
      if (f.picks[me]) return null
      const picks = { ...f.picks, [me]: k }
      if (!picks[them]) return { state: { ...f, picks }, turn: '*', note: 'picked 🤫' }
      const a = picks[me]
      const b = picks[them]
      const score = { ...f.score }
      if (beats(a, b)) score[me] = (score[me] ?? 0) + 1
      else if (beats(b, a)) score[them] = (score[them] ?? 0) + 1
      const winner = (score[me] ?? 0) >= 2 ? me : (score[them] ?? 0) >= 2 ? them : undefined
      const res = beats(a, b) ? 'won the round' : beats(b, a) ? 'lost the round' : 'tied the round'
      return { state: { picks: {}, score, last: { [me]: a, [them]: b }, round: f.round + 1 }, turn: '*', winner, note: `${res} ${ICON[a]} vs ${ICON[b]}` }
    })
  }
  useEffect(() => {
    if (mini) return
    const key = (e: KeyboardEvent) => {
      const k = ({ '1': 'r', '2': 'p', '3': 's', r: 'r', p: 'p', s: 's' } as Record<string, Pick>)[e.key.toLowerCase()]
      if (k && !(e.target as Element)?.closest?.('input, textarea')) pick(k)
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })
  return (
    <div className={`rps ${mini ? 'mini' : ''}`}>
      <div className="rps-score">
        <b>{state.score[me] ?? 0}</b>
        <span>first to 2</span>
        <b>{state.score[them] ?? 0}</b>
      </div>
      {state.last && (
        <div className="rps-last">
          <span className="rps-l me" title={NAME[state.last[me]]}><Art k={state.last[me]} /></span>
          <small>{beats(state.last[me], state.last[them]) ? 'You won that round' : beats(state.last[them], state.last[me]) ? 'They won that round' : 'Tie'}</small>
          <span className="rps-l them" title={NAME[state.last[them]]}><Art k={state.last[them]} /></span>
        </div>
      )}
      {!mini && (
        <>
          <div className="rps-picks">
            {(['r', 'p', 's'] as Pick[]).map((k, i) => (
              <button key={k} className={`rps-btn ${state.picks[me] === k ? 'on' : ''}`} disabled={!canMove || picked} onClick={() => pick(k)} aria-label={NAME[k]}>
                <span className="rps-pic"><Art k={k} /></span>
                <small>
                  {NAME[k]} <kbd>{i + 1}</kbd>
                </small>
              </button>
            ))}
          </div>
          <p className="rps-wait">{picked ? (theyPicked ? '' : 'Locked in. Waiting for them…') : theyPicked ? "They've picked. Your move!" : 'Pick one'}</p>
        </>
      )}
    </div>
  )
}

export const RockPaperScissors: GameDef<S> = {
  id: 'rps',
  name: 'Rock Paper Scissors',
  emoji: '✂️',
  tagline: 'Best of three, picks stay secret',
  hue: 140,
  Thumb: RpsThumb,
  howTo: ['You both pick in secret. Picks show once you both lock in.', 'Rock smashes scissors, scissors cut paper, paper wraps rock.', 'First to win 2 rounds takes it.', 'Keyboard: 1, 2, 3 (or R, P, S).'],
  init: () => ({ state: { picks: {}, score: {}, last: null, round: 1 }, turn: '*' }),
  waiting: (s, me) => !!s.picks[me],
  Board,
}
