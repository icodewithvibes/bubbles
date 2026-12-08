import type * as React from 'react'
import { useEffect, useRef, useState } from 'react'

import { DartBoardRings, DartsThumb, DartShape } from './art'
import type { BoardProps, GameDef } from './types'

// Darts: 3 rounds of 3 darts each. Your aim wobbles; tap when it lines up.
// Highest total wins. Board radius is 100 in SVG units.
interface Dart {
  x: number
  y: number
  pts: number
  label: string
}
interface S {
  /** each player's round totals */
  sc: Record<string, number[]>
  /** darts thrown so far in the current turn */
  cur: Dart[]
  /** darts of the last finished turn (shown to the other player) */
  prev: Dart[]
  by: string
}
const ROUNDS = 3
const NUMS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]

export function score(x: number, y: number): { pts: number; label: string } {
  const r = Math.hypot(x, y) / 100
  if (r > 1) return { pts: 0, label: 'Miss' }
  if (r < 0.045) return { pts: 50, label: 'BULLSEYE' }
  if (r < 0.1) return { pts: 25, label: 'Bull' }
  const deg = (Math.atan2(y, x) * 180) / Math.PI + 90
  const n = NUMS[((Math.round(deg / 18) % 20) + 20) % 20]
  if (r >= 0.55 && r < 0.62) return { pts: n * 3, label: `Triple ${n}` }
  if (r >= 0.93) return { pts: n * 2, label: `Double ${n}` }
  return { pts: n, label: `${n}` }
}
const total = (a: number[] = []) => a.reduce((s, v) => s + v, 0)

function Board({ state, players, me, canMove, mini, play }: BoardProps<S>) {
  const other = players[0] === me ? players[1] : players[0]
  const svg = useRef<SVGSVGElement>(null)
  const ret = useRef<SVGGElement>(null)
  const aim = useRef({ x: 0, y: 0 })
  const pos = useRef({ x: 0, y: 0 })
  const [flash, setFlash] = useState<Dart | null>(null)
  const myRounds = state.sc[me]?.length ?? 0
  const darts = canMove || state.by === me ? state.cur : state.cur.length ? state.cur : state.prev

  // The wobble: two slow sines plus a little jitter, bigger the further you aim from centre.
  useEffect(() => {
    if (mini || !canMove) return
    let raf = 0
    const t0 = performance.now()
    const seed = Math.random() * 10
    const tick = (t: number) => {
      const s = (t - t0) / 1000 + seed
      const amp = 16 + Math.hypot(aim.current.x, aim.current.y) * 0.08
      pos.current = {
        x: aim.current.x + Math.sin(s * 2.3) * amp + Math.sin(s * 5.1) * amp * 0.35,
        y: aim.current.y + Math.cos(s * 1.7) * amp + Math.sin(s * 4.3 + 1) * amp * 0.35,
      }
      ret.current?.setAttribute('transform', `translate(${pos.current.x} ${pos.current.y})`)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [mini, canMove])

  const toBoard = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * 240 - 120, y: ((e.clientY - r.top) / r.height) * 240 - 120 }
  }
  const throwDart = () => {
    if (!canMove) return
    const { x, y } = pos.current
    const s = score(x, y)
    const d: Dart = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, ...s }
    setFlash(d)
    setTimeout(() => setFlash(null), 1100)
    play((f) => {
      if (f.cur.length >= 3) return null
      const cur = [...f.cur, d]
      if (cur.length < 3) return { state: { ...f, cur, by: me }, turn: me, quiet: true }
      const sc = { ...f.sc, [me]: [...(f.sc[me] ?? []), total(cur.map((c) => c.pts))] }
      const finished = players.every((p) => (sc[p]?.length ?? 0) >= ROUNDS)
      const a = total(sc[me])
      const t = total(sc[other])
      return {
        state: { sc, cur: [], prev: cur, by: me },
        turn: other,
        winner: finished ? (a > t ? me : t > a ? other : 'draw') : undefined,
        note: `scored ${total(cur.map((c) => c.pts))}${cur.some((c) => c.pts === 50) ? ' 🎯' : ''}`,
      }
    })
  }
  useEffect(() => {
    if (mini) return
    const k = (e: KeyboardEvent) => {
      if (e.key === ' ' && !(e.target as HTMLElement).closest('input, textarea, button')) {
        e.preventDefault()
        throwDart()
      }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  })

  return (
    <div className={`darts ${mini ? 'mini' : ''}`}>
      <div className="darts-score">
        {players.map((p) => (
          <div key={p} className={p === me ? 'me' : ''}>
            <b>{total(state.sc[p])}</b>
            <span>
              {Array.from({ length: ROUNDS }, (_, r) => (
                <i key={r}>{state.sc[p]?.[r] ?? '·'}</i>
              ))}
            </span>
          </div>
        ))}
      </div>
      <svg
        ref={svg}
        viewBox="-120 -120 240 240"
        className={`darts-board ${canMove && !mini ? 'live' : ''}`}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons) aim.current = toBoard(e)
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') aim.current = toBoard(e)
        }}
        onPointerUp={() => !mini && throwDart()}
      >
        <circle r="118" fill="#1d1d1f" />
        <circle r="116" fill="#2b2b2e" />
        <DartBoardRings cx={0} cy={0} r={100} />
        {NUMS.map((n, i) => {
          const a = ((i * 18 - 90) * Math.PI) / 180
          return (
            <text key={n} x={Math.cos(a) * 109} y={Math.sin(a) * 109 + 3.5} textAnchor="middle" className="darts-num">
              {n}
            </text>
          )
        })}
        {darts.map((d, i) => (
          <g key={`${i}-${d.x}`} transform={`translate(${d.x} ${d.y})`}>
            <g className="darts-stuck" style={{ ['--i' as string]: i }}>
              <g transform="rotate(-140) scale(1.35)">
                <DartShape c={['#ff5c9a', '#4dc3ff', '#ffd23f'][i]} />
              </g>
            </g>
          </g>
        ))}
        {canMove && !mini && (
          <g ref={ret} className="darts-ret">
            <circle r="9" fill="none" stroke="#fff" strokeWidth="1.6" />
            <circle r="2" fill="#ff375f" />
            <path d="M-15 0h8M7 0h8M0-15v8M0 7v8" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}
      </svg>
      {!mini && (
        <p className="darts-hint">
          {flash ? <b className={`darts-flash ${flash.pts >= 40 ? 'big' : ''}`}>{flash.pts ? (/^\d+$/.test(flash.label) ? `+${flash.pts}` : `${flash.label}! +${flash.pts}`) : 'Miss 😬'}</b> : canMove ? `Round ${myRounds + 1} of ${ROUNDS} · dart ${state.cur.length + 1} of 3 · aim, then tap` : ''}
        </p>
      )}
    </div>
  )
}

export const Darts: GameDef<S> = {
  id: 'darts',
  name: 'Darts',
  emoji: '🎯',
  tagline: 'Steady hands, 3 rounds',
  hue: 45,
  Thumb: DartsThumb,
  howTo: [
    'Each turn you throw 3 darts. Three turns each.',
    'Your aim wobbles. Point where you want to go, then tap (or press Space) to throw.',
    'The thin outer ring is double, the middle ring is triple. The bullseye is 50.',
    'Aiming further from the middle makes the wobble bigger.',
    'Highest total after 3 rounds wins.',
  ],
  init: (p) => ({ state: { sc: {}, cur: [], prev: [], by: '' }, turn: p[0] }),
  Board,
}
