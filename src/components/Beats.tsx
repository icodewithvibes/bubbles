// Heartbeats UI: the 💗 button in a DM header, the send panel, and the
// welcome-back popup with a different hand-made animation for each kind.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type * as React from 'react'

import { inCall } from '@/kit/call.js'
import { fmtClock, fmtListTime, ms } from '@/kit/util.js'
import { BEATS, isAway, markBeatsSeen, pendingTotal, sendBeat, useBeats, type BeatDoc, type BeatKind } from '@/lib/beats'
import { firstName, otherMember } from '@/lib/select'
import type { Chat } from '@/lib/types'
import { get, useStore } from '@/store'
import { miniBeat } from './MiniBeat'
import { closePopover, isPopoverOpen, openPopover, UserAvatar } from './ui'

// ---------------------------------------------------------------------------
// Little hearts that float up from whatever you tapped.
// ---------------------------------------------------------------------------
function puff(from: Element, emoji: string) {
  const r = from.getBoundingClientRect()
  for (let i = 0; i < 5; i++) {
    const el = document.createElement('span')
    el.className = 'hb-puff'
    el.textContent = i === 0 ? emoji : ['💗', '💕', '✨', '💖'][i % 4]
    el.style.left = `${r.left + r.width / 2}px`
    el.style.top = `${r.top + r.height / 2}px`
    el.style.setProperty('--dx', `${(Math.random() - 0.5) * 120}px`)
    el.style.setProperty('--dy', `${-60 - Math.random() * 90}px`)
    el.style.setProperty('--rot', `${(Math.random() - 0.5) * 60}deg`)
    el.style.animationDelay = `${i * 60}ms`
    el.style.fontSize = `${i === 0 ? 30 : 14 + Math.random() * 10}px`
    document.body.appendChild(el)
    setTimeout(() => el.remove(), 1600)
  }
}

// Tap to send one; hold to keep sending (a steady heartbeat).
function KindButton({ c, b, n }: { c: Chat; b: (typeof BEATS)[number]; n?: number }) {
  const hold = useRef<{ t?: ReturnType<typeof setTimeout>; i?: ReturnType<typeof setInterval> }>({})
  const fire = (el: HTMLElement) => {
    sendBeat(c, b.id)
    miniBeat(el, b.id)
    el.classList.remove('pop')
    void el.offsetWidth
    el.classList.add('pop')
  }
  const stop = () => {
    clearTimeout(hold.current.t)
    clearInterval(hold.current.i)
    hold.current = {}
  }
  useEffect(() => stop, [])
  return (
    <button
      className={`hb-kind k-${b.id}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        const el = e.currentTarget
        fire(el)
        hold.current.t = setTimeout(() => (hold.current.i = setInterval(() => fire(el), 170)), 420)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={(e) => e.detail === 0 && fire(e.currentTarget)}
    >
      <span className="hb-emoji">{b.emoji}</span>
      <span>{b.label}</span>
      {!!n && <em>{n}</em>}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Send panel
// ---------------------------------------------------------------------------
function SendPanel({ c }: { c: Chat }) {
  const out = useBeats((s) => s.outgoing[c.id])
  const other = otherMember(c)
  const name = firstName(other)
  const [note, setNote] = useState('')
  const [writing, setWriting] = useState(false)
  const waiting = pendingTotal(out)
  useStore((s) => s.tick)
  useStore((s) => s.users)
  const away = isAway(other)
  return (
    <div className="hb-panel">
      <div className="hb-head">
        <div className="hb-beat-ico">💗</div>
        <div>
          <b>Send {name} a heartbeat</b>
          {away ? (
            <small className="hb-presence away">💤 {name} is away right now. These will be waiting for them.</small>
          ) : (
            <small className="hb-presence on">✨ {name} is on Bubbles now and will see it right away.</small>
          )}
        </div>
      </div>
      <div className="hb-kinds">
        {BEATS.map((b) => (
          <KindButton key={b.id} c={c} b={b} n={out?.pending?.[b.id]} />
        ))}
      </div>
      {writing ? (
        <form
          className="hb-note"
          onSubmit={(e) => {
            e.preventDefault()
            if (!note.trim()) return
            sendBeat(c, 'miss', note.trim())
            puff(e.currentTarget, '💌')
            setNote('')
            setWriting(false)
          }}
        >
          <input autoFocus maxLength={120} placeholder={`A little note for ${name}…`} value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn primary sm" disabled={!note.trim()}>
            Send 💌
          </button>
        </form>
      ) : (
        <button className="hb-add-note" onClick={() => setWriting(true)}>
          💌 Add a little love note
        </button>
      )}
      <div className="hb-status">
        {waiting ? (
          <>
            <b>{waiting}</b> waiting for {name}
            {out?.note ? ' · with a note' : ''}
          </>
        ) : out?.count ? (
          <>
            {name} saw them{out.seenAt ? ` · ${when(ms(out.seenAt as never))}` : ''} 💞 · <b>{out.count}</b> sent all time
          </>
        ) : (
          'Tap to send one. Hold to send lots.'
        )}
      </div>
    </div>
  )
}

export function BeatsButton({ c }: { c: Chat }) {
  const waiting = useBeats((s) => pendingTotal(s.outgoing[c.id]))
  return (
    <button
      className={`icon-btn hb-btn ${waiting ? 'has' : ''}`}
      title="Send a heartbeat"
      aria-label="Send a heartbeat"
      data-keep-pop
      onClick={(e) => (isPopoverOpen('hb-pop') ? closePopover() : openPopover(<SendPanel c={c} />, e.currentTarget, { place: 'bottom', cls: 'hb-pop' }))}
    >
      <svg viewBox="0 0 24 24" className="hb-ico">
        <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 4.5 6.6 4.5c2.2 0 3.7 1.3 4.6 2.7.9-1.4 2.4-2.7 4.6-2.7 3.7 0 5.7 3.9 4.2 7.3C19.5 16.4 12 21 12 21z" />
      </svg>
      {waiting > 0 && <span className="hb-count">{waiting > 99 ? '99+' : waiting}</span>}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Scenes. Each one is its own little animation.
// ---------------------------------------------------------------------------
const HEART = 'M50 88S8 62 4 34C1 16 14 4 28 4c10 0 18 6 22 14C54 10 62 4 72 4c14 0 27 12 24 30C92 62 50 88 50 88z'
type SceneProps = { count: number }

function HeartBloom({ count }: SceneProps) {
  const bits = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ a: (i / 26) * 360 + Math.random() * 8, d: 120 + Math.random() * 140, s: 12 + Math.random() * 18, delay: 0.5 + Math.random() * 0.5, e: ['💗', '💕', '💖', '✨', '💘'][i % 5] })), [])
  return (
    <div className="hb-scene s-bloom">
      {[0, 1, 2].map((i) => (
        <span key={i} className="hb-ring" style={{ animationDelay: `${0.4 + i * 0.6}s` }} />
      ))}
      {bits.map((b, i) => (
        <span key={i} className="hb-burst" style={{ '--a': `${b.a}deg`, '--d': `${b.d}px`, fontSize: b.s, animationDelay: `${b.delay}s` } as React.CSSProperties}>
          {b.e}
        </span>
      ))}
      <svg viewBox="0 0 100 92" className="hb-big-heart">
        <defs>
          <radialGradient id="hb-hg" cx="0.35" cy="0.3" r="0.85">
            <stop offset="0" stopColor="#ffd1e3" />
            <stop offset="0.35" stopColor="#ff5c9a" />
            <stop offset="1" stopColor="#c8104f" />
          </radialGradient>
        </defs>
        <path d={HEART} fill="url(#hb-hg)" />
        <path d="M22 16c-6 2-10 8-9 15" stroke="#fff" strokeOpacity="0.75" strokeWidth="5" strokeLinecap="round" fill="none" />
        <circle cx="30" cy="38" r="3" fill="#fff" opacity="0.6" />
        <text x="50" y="54" textAnchor="middle" className="hb-heart-num">
          <CountUp to={count} />
        </text>
      </svg>
    </div>
  )
}

function Balloons({ count }: SceneProps) {
  const n = Math.min(16, Math.max(5, count))
  const list = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        x: 6 + ((i * 61) % 88),
        c: ['#ff5c9a', '#ff8fb8', '#ff3d6e', '#c86bff', '#ffb3d1', '#ff7aa8'][i % 6],
        s: 0.7 + Math.random() * 0.6,
        delay: Math.random() * 1.6,
        dur: 5 + Math.random() * 3,
        sway: 2 + Math.random() * 2,
      })),
    [n],
  )
  return (
    <div className="hb-scene s-balloons">
      {list.map((b, i) => (
        <div key={i} className="hb-balloon" style={{ left: `${b.x}%`, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`, '--s': b.s } as React.CSSProperties}>
          <div className="hb-balloon-sway" style={{ animationDuration: `${b.sway}s` }}>
            <svg viewBox="0 0 60 120">
              <path d="M30 70 Q26 90 32 104 T30 120" stroke="#ffffffaa" strokeWidth="1.2" fill="none" />
              <path d="M30 66S3 50 2 30C1 18 10 8 19 8c6 0 9 4 11 8 2-4 5-8 11-8 9 0 18 10 17 22C57 50 30 66 30 66z" fill={b.c} />
              <path d="M27 66 L33 66 L30 71 Z" fill={b.c} />
              <path d="M13 20c-3 3-4 8-3 12" stroke="#fff" strokeOpacity="0.7" strokeWidth="3" strokeLinecap="round" fill="none" />
            </svg>
          </div>
        </div>
      ))}
    </div>
  )
}

function Hug(_: SceneProps) {
  return (
    <div className="hb-scene s-hug">
      <svg viewBox="0 0 400 260" className="hb-hug-svg">
        <defs>
          <radialGradient id="hb-pink" cx="0.4" cy="0.35" r="0.8">
            <stop offset="0" stopColor="#ffe0ec" />
            <stop offset="1" stopColor="#ff8fb8" />
          </radialGradient>
          <radialGradient id="hb-blue" cx="0.4" cy="0.35" r="0.8">
            <stop offset="0" stopColor="#e3f0ff" />
            <stop offset="1" stopColor="#8fb8ff" />
          </radialGradient>
        </defs>
        <ellipse cx="200" cy="236" rx="120" ry="10" fill="#000" opacity="0.15" className="hb-hug-shadow" />
        <g className="hb-hug-l">
          <g className="hb-squish-l">
            <ellipse cx="150" cy="160" rx="70" ry="72" fill="url(#hb-pink)" />
            <path d="M178 128 q8 -6 16 0" stroke="#5a2a3a" strokeWidth="4" fill="none" strokeLinecap="round" className="hb-eye-happy" />
            <path d="M140 128 q8 -6 16 0" stroke="#5a2a3a" strokeWidth="4" fill="none" strokeLinecap="round" className="hb-eye-happy" />
            <ellipse cx="136" cy="146" rx="10" ry="6" fill="#ff5c8a" opacity="0.5" />
            <ellipse cx="196" cy="146" rx="10" ry="6" fill="#ff5c8a" opacity="0.5" />
            <path d="M160 146 q6 6 12 0" stroke="#5a2a3a" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            <path d="M112 100 q-6 -22 10 -26 q4 14 -2 26z" fill="#ff8fb8" />
            <path d="M186 96 q8 -20 22 -14 q-6 12 -14 18z" fill="#ff8fb8" />
            <path d="M200 168 q30 -6 46 -24" stroke="#ff8fb8" strokeWidth="22" strokeLinecap="round" fill="none" className="hb-arm-l" />
          </g>
        </g>
        <g className="hb-hug-r">
          <g className="hb-squish-r">
            <ellipse cx="250" cy="164" rx="66" ry="68" fill="url(#hb-blue)" />
            <path d="M226 134 q8 -6 16 0" stroke="#22324f" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M262 134 q8 -6 16 0" stroke="#22324f" strokeWidth="4" fill="none" strokeLinecap="round" />
            <ellipse cx="222" cy="152" rx="10" ry="6" fill="#ff5c8a" opacity="0.45" />
            <ellipse cx="282" cy="152" rx="10" ry="6" fill="#ff5c8a" opacity="0.45" />
            <path d="M246 152 q6 6 12 0" stroke="#22324f" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            <path d="M200 176 q-30 -6 -40 -26" stroke="#8fb8ff" strokeWidth="22" strokeLinecap="round" fill="none" />
          </g>
        </g>
        <g className="hb-hug-heart">
          <path d={HEART} transform="translate(176 6) scale(0.48)" fill="#ff3d7f" />
        </g>
        {[
          [90, 60],
          [320, 70],
          [70, 190],
          [340, 200],
        ].map(([x, y], i) => (
          <path key={i} className="hb-spark" style={{ animationDelay: `${1.3 + i * 0.15}s` }} d={`M${x} ${y - 9} L${x + 2.5} ${y - 2.5} L${x + 9} ${y} L${x + 2.5} ${y + 2.5} L${x} ${y + 9} L${x - 2.5} ${y + 2.5} L${x - 9} ${y} L${x - 2.5} ${y - 2.5} Z`} fill="#ffe27a" />
        ))}
      </svg>
    </div>
  )
}

function Kisses({ count }: SceneProps) {
  const n = Math.min(14, Math.max(4, count))
  const marks = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        x: 8 + Math.random() * 84,
        y: 8 + Math.random() * 80,
        r: (Math.random() - 0.5) * 60,
        s: 0.6 + Math.random() * 0.7,
        d: 0.5 + i * 0.18,
        c: ['#e0245e', '#ff3d7f', '#c2185b', '#ff6fa3'][i % 4],
      })),
    [n],
  )
  return (
    <div className="hb-scene s-kiss">
      {marks.map((m, i) => (
        <svg key={i} viewBox="0 0 100 60" className="hb-kiss-mark" style={{ left: `${m.x}%`, top: `${m.y}%`, '--r': `${m.r}deg`, '--s': m.s, animationDelay: `${m.d}s` } as React.CSSProperties}>
          <path d="M6 30 Q22 8 40 16 Q50 6 60 16 Q78 8 94 30 Q76 28 50 31 Q24 28 6 30Z" fill={m.c} />
          <path d="M8 32 Q26 34 50 33 Q74 34 92 32 Q76 56 50 56 Q24 56 8 32Z" fill={m.c} />
          <path d="M20 22 q10 -6 18 -2 M62 20 q10 -4 18 2 M24 44 q14 6 26 4 M58 46 q10 0 18 -6" stroke="#fff" strokeOpacity="0.35" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      ))}
      <svg viewBox="0 0 200 130" className="hb-lips">
        <defs>
          <linearGradient id="hb-lip" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff4d8d" />
            <stop offset="1" stopColor="#b80f4a" />
          </linearGradient>
        </defs>
        <path d="M10 62 Q44 14 82 32 Q100 14 118 32 Q156 14 190 62 Q150 58 100 64 Q50 58 10 62Z" fill="url(#hb-lip)" />
        <path d="M12 66 Q50 70 100 68 Q150 70 188 66 Q152 122 100 122 Q48 122 12 66Z" fill="url(#hb-lip)" />
        <path d="M40 86 q24 16 52 14" stroke="#fff" strokeOpacity="0.55" strokeWidth="6" strokeLinecap="round" fill="none" />
        <path d="M60 36 q14 -8 22 0" stroke="#fff" strokeOpacity="0.5" strokeWidth="4" strokeLinecap="round" fill="none" />
      </svg>
    </div>
  )
}

// Heart shape traced in stars: the lines draw in, then the heart glows.
const STAR_PTS: [number, number][] = [
  [50, 30], [62, 16], [78, 12], [92, 22], [94, 40], [84, 58], [68, 74], [50, 88], [32, 74], [16, 58], [6, 40], [8, 22], [22, 12], [38, 16],
]
function Constellation(_: SceneProps) {
  const path = STAR_PTS.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ') + ' Z'
  const bg = useMemo(() => Array.from({ length: 60 }, () => ({ x: Math.random() * 100, y: Math.random() * 100, s: Math.random() * 1.6 + 0.4, d: Math.random() * 3 })), [])
  return (
    <div className="hb-scene s-stars">
      <div className="hb-night" />
      {bg.map((s, i) => (
        <span key={i} className="hb-tw" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s * 2, height: s.s * 2, animationDelay: `${s.d}s` }} />
      ))}
      <span className="hb-shoot" />
      <svg viewBox="0 0 100 100" className="hb-const">
        <defs>
          <radialGradient id="hb-cg">
            <stop offset="0" stopColor="#ffb3d1" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ff5c9a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path d={path} className="hb-const-fill" fill="url(#hb-cg)" />
        <path d={path} className="hb-const-line" pathLength={100} />
        {STAR_PTS.map(([x, y], i) => (
          <g key={i} className="hb-const-star" style={{ animationDelay: `${0.2 + i * 0.12}s` }}>
            <circle cx={x} cy={y} r="1.6" fill="#fff" />
            <circle cx={x} cy={y} r="4" fill="#fff" opacity="0.25" />
          </g>
        ))}
      </svg>
    </div>
  )
}

function Goodnight(_: SceneProps) {
  const stars = useMemo(() => Array.from({ length: 22 }, () => ({ x: Math.random() * 100, y: Math.random() * 70, d: Math.random() * 3, s: 8 + Math.random() * 10 })), [])
  return (
    <div className="hb-scene s-night">
      <div className="hb-night deep" />
      {stars.map((s, i) => (
        <svg key={i} viewBox="0 0 20 20" className="hb-star5" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, animationDelay: `${s.d}s` }}>
          <path d="M10 1l2.6 5.6 6 .7-4.5 4.1 1.2 6L10 14.4 4.7 17.4l1.2-6L1.4 7.3l6-.7z" fill="#fff3b0" />
        </svg>
      ))}
      <div className="hb-cloud c1" />
      <div className="hb-cloud c2" />
      <div className="hb-moon-swing">
        <span className="hb-moon-string" />
        <svg viewBox="0 0 140 150" className="hb-moon">
          <defs>
            <radialGradient id="hb-mg" cx="0.4" cy="0.4" r="0.7">
              <stop offset="0" stopColor="#fffbe0" />
              <stop offset="1" stopColor="#ffd66b" />
            </radialGradient>
          </defs>
          <path d="M92 18 A58 58 0 1 0 122 112 A48 48 0 1 1 92 18Z" fill="url(#hb-mg)" />
          <path d="M60 72 q6 5 12 0" stroke="#8a6a20" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M44 96 q8 6 16 2" stroke="#8a6a20" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx="50" cy="84" rx="7" ry="4" fill="#ff9aa8" opacity="0.5" />
          {/* nightcap */}
          <path d="M70 26 Q96 -4 128 20 Q110 18 96 30 Z" fill="#6b7cff" />
          <path d="M68 28 Q84 20 98 32" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
          <circle cx="129" cy="21" r="6" fill="#fff" />
        </svg>
        <span className="hb-z z1">z</span>
        <span className="hb-z z2">z</span>
        <span className="hb-z z3">Z</span>
      </div>
    </div>
  )
}

function Letter({ note }: { note: string }) {
  return (
    <div className="hb-scene s-letter">
      <div className="hb-env">
        <div className="hb-env-back" />
        <div className="hb-paper">
          <p>{note}</p>
          <span>💕</span>
        </div>
        <div className="hb-env-front" />
        <div className="hb-env-flap" />
        <div className="hb-seal">♥</div>
      </div>
    </div>
  )
}

const when = (t: number) => (fmtListTime(t) === fmtClock(t) ? fmtClock(t) : `${fmtListTime(t)} ${fmtClock(t)}`)
function rangeText(d: BeatDoc) {
  const log = d.log ?? []
  const a = log.length ? log[0].t : ms(d.since as never)
  const b = log.length ? log[log.length - 1].t : ms(d.last as never)
  if (!a) return null
  if (!b || b - a < 60e3) return <>at {when(a)} · </>
  return (
    <>
      {when(a)} → {fmtClock(b)} ·{' '}
    </>
  )
}

/** A little strip showing when each heartbeat arrived. */
function Timeline({ log }: { log?: { t: number; k: BeatKind }[] }) {
  if (!log || log.length < 2) return null
  const a = log[0].t
  const b = log[log.length - 1].t
  const span = Math.max(b - a, 60e3)
  const icon = Object.fromEntries(BEATS.map((x) => [x.id, x.emoji]))
  // Taps within a few % of each other stack up instead of overlapping.
  const stacks = new Map<number, number>()
  return (
    <div className="hb-tl" aria-label="When they arrived">
      <div className="hb-tl-line" />
      {log.map((e, i) => {
        const x = Math.round(((e.t - a) / span) * 16) * 6.25
        const h = stacks.get(x) ?? 0
        stacks.set(x, h + 1)
        if (h > 3) return null
        return (
          <span key={i} className="hb-tl-dot" style={{ left: `${x}%`, bottom: `${8 + h * 13}px`, animationDelay: `${1.4 + i * 0.05}s` }}>
            {icon[e.k]}
          </span>
        )
      })}
      <small className="l">{fmtClock(a)}</small>
      <small className="r">{fmtClock(b)}</small>
    </div>
  )
}

function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    const start = performance.now() + 450
    const dur = Math.min(1600, 500 + to * 60)
    let raf = 0
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / dur))
      setN(Math.round(to * (1 - Math.pow(1 - t, 3))))
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return <>{n}</>
}

// ---------------------------------------------------------------------------
// Welcome-back popup
// ---------------------------------------------------------------------------
type Variant = 'bloom' | 'balloons' | 'hug' | 'kiss' | 'stars' | 'night' | 'letter'

export function pickVariant(d: BeatDoc): Variant {
  if (d.note) return 'letter'
  const p = d.pending ?? {}
  const top = (Object.entries(p) as [BeatKind, number][]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'miss'
  if (top === 'miss') return Math.random() < 0.5 ? 'bloom' : 'balloons'
  return ({ hug: 'hug', kiss: 'kiss', think: 'stars', night: 'night' } as const)[top]
}

const HEADLINE: Record<Variant, (name: string, n: number) => string> = {
  bloom: (a, n) => `${a} missed you ${n === 1 ? 'once' : `${n} times`}`,
  balloons: (a, n) => `${n} heartbeat${n === 1 ? '' : 's'} from ${a}`,
  hug: (a, n) => (n === 1 ? `${a} sent you a big hug` : `${a} sent you ${n} big hugs`),
  kiss: (a, n) => (n === 1 ? `${a} sent you a kiss` : `${a} sent you ${n} kisses`),
  stars: (a, n) => `${a} was thinking of you${n > 1 ? ` · ${n}×` : ''}`,
  night: (a) => `${a} said goodnight`,
  letter: (a) => `A little note from ${a}`,
}

export function BeatsPopup({ chatId, from, d, variant, onClose }: { chatId: string; from: string; d: BeatDoc; variant?: Variant; onClose: () => void }) {
  const [v] = useState<Variant>(() => variant ?? pickVariant(d))
  const [closing, setClosing] = useState(false)
  const total = pendingTotal(d)
  const name = firstName(from)
  const c = useStore((s) => s.chats[chatId])
  const close = () => {
    if (closing) return
    setClosing(true)
    setTimeout(onClose, 380)
  }
  const Scene = { bloom: HeartBloom, balloons: Balloons, hug: Hug, kiss: Kisses, stars: Constellation, night: Goodnight, letter: null }[v]
  return createPortal(
    <div className={`hb-overlay v-${v} ${closing ? 'out' : ''}`} onClick={(e) => e.target === e.currentTarget && close()}>
      {Scene ? <Scene count={total} /> : <Letter note={d.note ?? ''} />}
      <div className="hb-card" role="dialog" aria-label="Heartbeats">
        <div className="hb-from">
          <UserAvatar uid={from} size={44} />
          <span className="hb-av-heart">💗</span>
        </div>
        {(d.away ?? 0) > 0 && (
          <div className="hb-away">
            💤 While you were away{(d.away ?? 0) < total ? ` · ${d.away} of them` : ''}
          </div>
        )}
        <h2>{HEADLINE[v](name, total)}</h2>
        <div className="hb-chips">
          {BEATS.filter((b) => d.pending?.[b.id]).map((b) => (
            <span key={b.id}>
              {b.emoji} <b>×{d.pending![b.id]}</b>
            </span>
          ))}
        </div>
        <Timeline log={d.log} />
        <p className="hb-meta">
          {rangeText(d)}
          {d.count} all time
        </p>
        <div className="hb-actions">
          <button
            className="btn primary"
            onClick={(e) => {
              if (c) {
                sendBeat(c, 'miss')
                miniBeat(e.currentTarget, 'miss')
              }
              setTimeout(close, 650)
            }}
          >
            Send one back 💗
          </button>
          <button
            className="btn"
            onClick={() => {
              location.hash = `#/chat/${chatId}`
              close()
            }}
          >
            Open chat
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** Shows the popup once per batch when you're actually looking at the app. */
export function BeatsHost() {
  const incoming = useBeats((s) => s.incoming)
  const dismissed = useBeats((s) => s.dismissed)
  const uid = useStore((s) => s.uid)
  const [retry, setRetry] = useState(0)
  const [showing, setShowing] = useState<{ chatId: string; from: string; d: BeatDoc } | null>(null)
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    const on = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  useEffect(() => {
    if (showing || !visible || !uid) return
    if (inCall()) {
      const t = setTimeout(() => setRetry((r) => r + 1), 5000)
      return () => clearTimeout(t)
    }
    const next = Object.entries(incoming).find(([id, d]) => d && d.to === uid && pendingTotal(d) > 0 && dismissed[id] !== d.count)
    if (!next) return
    // A short pause so a burst of taps arrives as one popup.
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const [chatId, d] = next
      const c = get().chats[chatId]
      if (!c || !d) return
      setShowing({ chatId, from: otherMember(c), d })
      void markBeatsSeen(chatId, otherMember(c), d).catch(() => {})
    }, 1200)
    return () => clearTimeout(timer.current)
  }, [incoming, dismissed, visible, uid, showing, retry])
  // In another tab? Let the tab itself say it.
  const waitingFrom = Object.entries(incoming).find(([id, d]) => d && d.to === uid && pendingTotal(d) > 0 && dismissed[id] !== d.count)
  useEffect(() => {
    if (visible || !waitingFrom) return
    const c = get().chats[waitingFrom[0]]
    if (!c) return
    const orig = document.title
    const n = pendingTotal(waitingFrom[1])
    let on = true
    const t = setInterval(() => {
      document.title = on ? `💗 (${n}) ${firstName(otherMember(c))} misses you` : orig
      on = !on
    }, 1500)
    return () => {
      clearInterval(t)
      document.title = orig
    }
  }, [visible, waitingFrom?.[0], waitingFrom?.[1]?.count])
  if (!showing) return null
  return <BeatsPopup key={`${showing.chatId}-${showing.d.count}`} {...showing} onClose={() => setShowing(null)} />
}
