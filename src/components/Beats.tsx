// Heartbeats UI: the 💗 button in a DM header, the send panel, and the
// welcome-back popup with a different hand-made animation for each kind.
import { ActionIcon } from './ActionIcon'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type * as React from 'react'

import { inCall } from '@/kit/call.js'
import { fmtClock, fmtListTime, ms } from '@/kit/util.js'
import { BEATS, isAway, markBeatsSeen, pendingTotal, sendBeat, sentToday, sharedStreak, takeBackBeats, theyJustSent, useBeats, type BeatDoc, type BeatKind } from '@/lib/beats'
import { firstName, otherMember } from '@/lib/select'
import type { Chat } from '@/lib/types'
import { closeModal, get, openModal, useStore } from '@/store'
import { flyBeat, liveHearts, miniBeat, sameTime } from './MiniBeat'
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

const sameShown: Record<string, number> = {}

// Tap to send one; hold to keep sending (a steady heartbeat).
function KindButton({ c, b, n, fx }: { c: Chat; b: (typeof BEATS)[number]; n?: number; fx: string }) {
  const hold = useRef<{ t?: ReturnType<typeof setTimeout>; i?: ReturnType<typeof setInterval> }>({})
  const fire = (el: HTMLElement) => {
    sendBeat(c, b.id, undefined, fx)
    miniBeat(el, b.id)
    flyBeat(el, b.id)
    navigator.vibrate?.(10)
    const inc = useBeats.getState().incoming[c.id]
    if (theyJustSent(inc) && Date.now() - (sameShown[c.id] ?? 0) > 10 * 60e3) {
      sameShown[c.id] = Date.now()
      setTimeout(() => sameTime(firstName(otherMember(c))), 500)
    }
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
function Streak({ out, inc, name }: { out?: BeatDoc | null; inc?: BeatDoc | null; name: string }) {
  const n = sharedStreak(out, inc)
  const me = sentToday(out)
  const them = sentToday(inc)
  let text: React.ReactNode
  if (n >= 1 && me && them) text = <><b>{n}-day streak!</b> You both sent one today 🥰</>
  else if (n >= 1 && me) text = <><b>{n}-day streak.</b> Waiting on {name} to send one today.</>
  else if (n >= 1) text = <><b>{n}-day streak</b> at risk! Send one today to keep it.</>
  else if (them) text = <>{name} sent you one today. Send one back to start a <b>streak</b>.</>
  else text = <>Send each other one every day to build a <b>streak</b>.</>
  return (
    <div className={`hb-streak ${n ? '' : 'cold'}`}>
      <span className="fl">🔥</span>
      <span>{text}</span>
    </div>
  )
}

function SendPanel({ c }: { c: Chat }) {
  const out = useBeats((s) => s.outgoing[c.id])
  const inc = useBeats((s) => s.incoming[c.id])
  const other = otherMember(c)
  const name = firstName(other)
  const [note, setNote] = useState('')
  const [writing, setWriting] = useState(false)
  const waiting = pendingTotal(out)
  useStore((s) => s.tick)
  useStore((s) => s.users)
  const away = isAway(other)
  const fxKey = `bubbles.beatFx.${c.id}`
  const [fx, setFx] = useState(() => localStorage.getItem(fxKey) || 'auto')
  const pickFx = (v: string) => {
    setFx(v)
    localStorage.setItem(fxKey, v)
  }
  const preview = () => {
    const now = Date.now()
    const pending = out?.pending && pendingTotal(out) ? out.pending : { miss: 7, hug: 2 }
    const n = Object.values(pending).reduce((a, b) => a + (b ?? 0), 0)
    const d: BeatDoc = { to: other, count: n, pending, away: away ? n : 0, fx, log: Array.from({ length: Math.min(n, 20) }, (_, i) => ({ t: now - (n - i) * 900e3, k: 'miss' as BeatKind })) }
    closePopover()
    openModal(<BeatsPopup chatId={c.id} from={get().uid ?? ''} to={other} d={d} preview onClose={closeModal} />)
  }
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
      <Streak out={out} inc={inc} name={name} />
      <div className="hb-kinds">
        {BEATS.map((b) => (
          <KindButton key={b.id} c={c} b={b} n={out?.pending?.[b.id]} fx={fx} />
        ))}
      </div>
      <div className="hb-fx">
        <div className="hb-fx-head">
          <span>What {name} will see</span>
          <button onClick={preview}>👀 Preview</button>
        </div>
        <div className="hb-fx-row">
          {FX.map((o) => (
            <button key={o.id} className={fx === o.id ? 'on' : ''} onClick={() => pickFx(o.id)} title={o.label}>
              <i>{o.icon}</i>
              <small>{o.label}</small>
            </button>
          ))}
        </div>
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
            <button
              className="hb-takeback"
              onClick={() => {
                if (confirm(`Take back the ${waiting} waiting for ${name}? They won't see them.`)) void takeBackBeats(c)
              }}
            >
              Take back
            </button>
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
      data-agent="heartbeat"
      title="Send a heartbeat"
      aria-label="Send a heartbeat"
      data-keep-pop
      onClick={(e) => (isPopoverOpen('hb-pop') ? closePopover() : openPopover(<SendPanel c={c} />, e.currentTarget, { place: 'bottom', cls: 'hb-pop' }))}
    >
      <ActionIcon name="heart">
        <svg viewBox="0 0 24 24" className="hb-ico">
          <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 4.5 6.6 4.5c2.2 0 3.7 1.3 4.6 2.7.9-1.4 2.4-2.7 4.6-2.7 3.7 0 5.7 3.9 4.2 7.3C19.5 16.4 12 21 12 21z" />
        </svg>
      </ActionIcon>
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
// ---------- v2.8: shared twinkles ----------
function Twinkles() {
  const list = useMemo(() => Array.from({ length: 22 }, () => ({ x: Math.random() * 100, y: Math.random() * 70, s: 6 + Math.random() * 12, d: Math.random() * 3, dur: 1.6 + Math.random() * 1.8 })), [])
  return (
    <div className="hb-scene hb-twinkles" aria-hidden>
      {list.map((t, i) => (
        <svg key={i} viewBox="0 0 20 20" style={{ left: `${t.x}%`, top: `${t.y}%`, width: t.s, animationDelay: `${t.d}s`, animationDuration: `${t.dur}s` }}>
          <path d="M10 0 L12 8 L20 10 L12 12 L10 20 L8 12 L0 10 L8 8 Z" fill={i % 3 ? '#fff' : '#ffd1e3'} />
        </svg>
      ))}
    </div>
  )
}

// ---------- v2.7 scenes ----------
const heartPt = (t: number) => ({ x: 16 * Math.sin(t) ** 3, y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) })

/** A glass jar filling up with one heart per beat. */
function Jar({ count }: SceneProps) {
  const n = Math.min(30, Math.max(3, count))
  const hearts = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        const row = Math.floor(i / 5)
        const col = i % 5
        return { x: 148 + col * 22 + (row % 2) * 9 + (Math.random() * 4 - 2), y: 272 - row * 19, r: Math.random() * 40 - 20, c: ['#ff5c9a', '#ff8fb8', '#e0245e', '#ffb3d1', '#c86bff'][i % 5], d: 0.5 + i * 0.09 }
      }),
    [n],
  )
  return (
    <div className="hb-scene s-jar">
      <svg viewBox="100 40 200 260" className="hb-jar">
        <defs>
          <linearGradient id="hb-glass" x1="0" x2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".28" />
            <stop offset=".25" stopColor="#fff" stopOpacity=".08" />
            <stop offset=".8" stopColor="#fff" stopOpacity=".05" />
            <stop offset="1" stopColor="#fff" stopOpacity=".25" />
          </linearGradient>
          <clipPath id="hb-jarclip">
            <path d="M140 100 Q130 110 130 130 L130 270 Q130 292 152 292 L248 292 Q270 292 270 270 L270 130 Q270 110 260 100 Z" />
          </clipPath>
        </defs>
        <g clipPath="url(#hb-jarclip)">
          {hearts.map((h, i) => (
            <g key={i} transform={`translate(${h.x} ${h.y}) rotate(${h.r})`}>
              <g className="hb-jar-drop" style={{ animationDelay: `${h.d}s` }}>
                <path d={HEART} transform="translate(-11 -10) scale(.22)" fill={h.c} />
                <circle cx="-5" cy="-4" r="1.6" fill="#fff" opacity=".7" />
              </g>
            </g>
          ))}
        </g>
        <path d="M140 100 Q130 110 130 130 L130 270 Q130 292 152 292 L248 292 Q270 292 270 270 L270 130 Q270 110 260 100 Z" fill="url(#hb-glass)" stroke="#fff" strokeOpacity=".7" strokeWidth="3" />
        <path d="M142 130 L142 262" stroke="#fff" strokeOpacity=".5" strokeWidth="5" strokeLinecap="round" />
        <g className="hb-jar-lid" style={{ animationDelay: `${0.6 + n * 0.09 + 0.5}s` }}>
          <rect x="134" y="74" width="132" height="28" rx="7" fill="#ff8fb8" stroke="#fff" strokeOpacity=".6" strokeWidth="2" />
          <path d="M134 84 H266 M134 92 H266" stroke="#e0245e" strokeOpacity=".35" strokeWidth="2" />
          <path d={HEART} transform="translate(191 80) scale(.18)" fill="#fff" />
        </g>
        <path className="hb-jar-shine" d="M150 120 L150 250" stroke="#fff" strokeWidth="10" strokeLinecap="round" style={{ animationDelay: `${0.6 + n * 0.09 + 1}s` }} />
        <g className="hb-jar-tag">
          <path d="M240 150 L272 150 L282 166 L272 182 L240 182 Z" fill="#fff6e0" stroke="#d9a441" strokeWidth="1.5" />
          <circle cx="273" cy="166" r="2.5" fill="#d9a441" />
          <text x="256" y="171" textAnchor="middle" className="hb-jar-num">
            <CountUp to={count} />
          </text>
        </g>
      </svg>
    </div>
  )
}

/** Paper planes looping hearts in the sky, leaving dotted trails. */
function Planes(_: SceneProps) {
  const paths = [
    'M200 230 C140 180 60 160 70 90 C80 30 170 30 200 100 C230 30 320 30 330 90 C340 160 260 180 200 230 Z',
    'M200 200 C170 170 120 150 125 110 C130 75 180 75 200 120 C220 75 270 75 275 110 C280 150 230 170 200 200 Z',
  ]
  return (
    <div className="hb-scene s-planes">
      <div className="hb-sky">
        <svg viewBox="0 0 400 280" className="hb-trails">
          <defs>
            {paths.map((d, i) => (
              <mask key={i} id={`hb-tm${i}`} maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="280">
                <path d={d} pathLength={100} className="hb-trail-mask" style={{ animationDelay: `${0.3 + i * 0.9}s` }} />
              </mask>
            ))}
          </defs>
          {paths.map((d, i) => (
            <path key={i} d={d} className="hb-trail" mask={`url(#hb-tm${i})`} />
          ))}
        </svg>
        {paths.map((d, i) => (
          <div key={i} className="hb-plane" style={{ offsetPath: `path('${d}')`, animationDelay: `${0.3 + i * 0.9}s` } as React.CSSProperties}>
            <svg viewBox="0 0 60 40">
              <path d="M2 20 L58 4 L30 36 L24 24 Z" fill="#fff" />
              <path d="M24 24 L58 4 L30 36 Z" fill="#ffd1e3" />
              <path d="M24 24 L58 4 L18 30 Z" fill="#e9e3f5" />
            </svg>
          </div>
        ))}
        {[0, 1, 2].map((i) => (
          <svg key={i} viewBox="0 0 100 92" className="hb-plane-heart" style={{ left: `${30 + i * 20}%`, animationDelay: `${3.4 + i * 0.25}s` }}>
            <path d={HEART} fill="#ff5c9a" />
          </svg>
        ))}
      </div>
    </div>
  )
}

/** Heart-shaped fireworks going off one after another. */
function Fireworks({ count }: SceneProps) {
  const shows = useMemo(() => {
    const n = Math.min(6, Math.max(3, Math.ceil(count / 3)))
    return Array.from({ length: n }, (_, i) => ({
      x: 18 + ((i * 37) % 64),
      y: 14 + ((i * 23) % 24),
      c: ['#ff5c9a', '#ffd23f', '#c86bff', '#4dc3ff', '#ff8fb8', '#4dff88'][i % 6],
      d: 0.3 + i * 0.7,
      s: 5 + Math.random() * 2.5,
    }))
  }, [count])
  return (
    <div className="hb-scene s-fireworks">
      {shows.map((f, i) => (
        <div key={i} className="hb-fw" style={{ left: `${f.x}%`, top: `${f.y}vh`, '--c': f.c, '--dl': `${f.d}s` } as React.CSSProperties}>
          <span className="hb-fw-rocket" />
          {Array.from({ length: 28 }, (_, k) => {
            const p = heartPt((k / 28) * Math.PI * 2)
            return <span key={k} className="hb-fw-dot" style={{ '--x': `${p.x * f.s}px`, '--y': `${p.y * f.s}px` } as React.CSSProperties} />
          })}
          <span className="hb-fw-flash" />
        </div>
      ))}
    </div>
  )
}

/** Soap bubbles, each with a heart inside, that float up and pop. */
function HeartBubbles({ count }: SceneProps) {
  const list = useMemo(
    () =>
      Array.from({ length: Math.min(18, Math.max(8, count)) }, (_, i) => ({
        x: 4 + ((i * 53) % 90),
        s: 46 + Math.random() * 54,
        d: Math.random() * 2.4,
        dur: 4.5 + Math.random() * 2.5,
        pop: 45 + Math.random() * 35,
        c: ['#ff5c9a', '#c86bff', '#ff8fb8', '#4dc3ff'][i % 4],
      })),
    [count],
  )
  return (
    <div className="hb-scene s-bubbles">
      {list.map((b, i) => (
        <div key={i} className="hb-bub" style={{ left: `${b.x}%`, width: b.s, height: b.s, animationDelay: `${b.d}s`, animationDuration: `${b.dur}s`, '--pop': `${-b.pop}vh` } as React.CSSProperties}>
          <div className="hb-bub-in" style={{ animationDuration: `${1.6 + (i % 3) * 0.4}s` }}>
            <svg viewBox="0 0 100 92">
              <path d={HEART} fill={b.c} />
              <path d="M24 18c-6 2-9 7-9 13" stroke="#fff" strokeOpacity=".7" strokeWidth="6" strokeLinecap="round" fill="none" />
            </svg>
          </div>
        </div>
      ))}
    </div>
  )
}

/** A little garden: stems grow, leaves unfurl, heart flowers bloom. */
function Garden(_: SceneProps) {
  const flowers = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => {
        const x = 24 + i * 44 + (Math.random() * 14 - 7)
        const h = 70 + Math.random() * 80
        return { x, h, bend: Math.random() * 30 - 15, c: ['#ff5c9a', '#ff8fb8', '#c86bff', '#ff3d6e', '#ffb3d1'][i % 5], d: 0.2 + i * 0.16, s: 0.24 + Math.random() * 0.1 }
      }),
    [],
  )
  return (
    <div className="hb-scene s-garden">
      <svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMax meet" className="hb-garden">
        <path d="M0 214 Q100 200 200 210 T400 206 V220 H0 Z" fill="#3f8f3a" />
        {flowers.map((f, i) => {
          const top = { x: f.x + f.bend, y: 212 - f.h }
          return (
            <g key={i} className="hb-flower" style={{ animationDelay: `${f.d + 1.2}s` }}>
              <path d={`M${f.x} 212 Q${f.x - f.bend} ${212 - f.h / 2} ${top.x} ${top.y}`} className="hb-stem" style={{ animationDelay: `${f.d}s` }} />
              <g transform={`translate(${f.x - f.bend / 2} ${212 - f.h * 0.45})`}>
                <path d="M0 0 Q14 -12 24 -4 Q12 6 0 0Z" fill="#5cbf4f" className="hb-leaf" style={{ animationDelay: `${f.d + 0.5}s` }} />
              </g>
              <g transform={`translate(${top.x} ${top.y})`}>
                <g className="hb-bloom" style={{ animationDelay: `${f.d + 0.8}s` }}>
                  <path d={HEART} transform={`scale(${f.s}) translate(-50 -60)`} fill={f.c} />
                  <circle cx={-3} cy={-6} r="2" fill="#fff" opacity=".7" />
                </g>
              </g>
            </g>
          )
        })}
        {Array.from({ length: 10 }, (_, i) => (
          <ellipse key={`p${i}`} className="hb-petal" cx={20 + i * 40} cy={-10} rx="4" ry="2.6" fill={['#ff8fb8', '#ffd1e3', '#c86bff'][i % 3]} style={{ animationDelay: `${2 + i * 0.7}s`, animationDuration: `${5 + (i % 4)}s` }} />
        ))}
        {[0, 1].map((i) => (
          <g key={i} className={`hb-bfly b${i}`}>
            <path d="M0 0 C-8 -10 -14 -2 -10 4 C-6 8 -2 4 0 0 C2 4 6 8 10 4 C14 -2 8 -10 0 0Z" fill={i ? '#ffd23f' : '#4dc3ff'} className="hb-wing" />
            <rect x="-.8" y="-5" width="1.6" height="10" rx=".8" fill="#3b2410" />
          </g>
        ))}
      </svg>
    </div>
  )
}


/** Each kind with its count; retired kinds fold into "miss you". */
function chips(d: BeatDoc) {
  const p = { ...(d.pending ?? {}) } as Record<string, number>
  const known = new Set(BEATS.map((b) => b.id as string))
  for (const k of Object.keys(p)) if (!known.has(k)) {
    p.miss = (p.miss ?? 0) + p[k]
    delete p[k]
  }
  return BEATS.filter((b) => p[b.id]).map((b) => ({ ...b, n: p[b.id] }))
}
function headline(name: string, d: BeatDoc, total: number) {
  const cs = chips(d)
  if (cs.length === 1) {
    const c = cs[0]
    if (c.id === 'miss') return total === 1 ? `${name} misses you` : `${name} missed you ${total} times`
    if (c.id === 'think') return total === 1 ? `${name} was thinking of you` : `${name} thought of you ${total} times`
    return `${name} sent you ${total === 1 ? `a ${c.one}` : `${total} ${c.many}`}`
  }
  if (!cs.length && d.note) return `${name} sent you a note`
  return `${name} sent you ${total} heartbeats`
}

function PopStreak({ chatId, d }: { chatId: string; d: BeatDoc }) {
  const out = useBeats((s) => s.outgoing[chatId])
  const n = sharedStreak(out, d)
  if (!n) return null
  return <div className="hb-streak-pop">🔥 {n}-day streak{sentToday(out) ? '' : ' · send one back to keep it'}</div>
}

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
  const icon: Record<string, string> = { night: '💗', ...Object.fromEntries(BEATS.map((x) => [x.id, x.emoji])) }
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
type Variant = 'bloom' | 'balloons' | 'hug' | 'kiss' | 'stars' | 'letter' | 'jar' | 'planes' | 'fireworks' | 'bubbles' | 'garden'

const FX: { id: string; icon: string; label: string }[] = [
  { id: 'auto', icon: '🎲', label: 'Surprise' },
  { id: 'bloom', icon: '💗', label: 'Big heart' },
  { id: 'jar', icon: '🫙', label: 'Love jar' },
  { id: 'fireworks', icon: '🎆', label: 'Fireworks' },
  { id: 'planes', icon: '✈️', label: 'Planes' },
  { id: 'bubbles', icon: '🫧', label: 'Bubbles' },
  { id: 'garden', icon: '🌷', label: 'Garden' },
  { id: 'balloons', icon: '🎈', label: 'Balloons' },
  { id: 'hug', icon: '🤗', label: 'Hug' },
  { id: 'kiss', icon: '😘', label: 'Kisses' },
  { id: 'stars', icon: '✨', label: 'Stars' },
]

export function pickVariant(d: BeatDoc): Variant {
  if (d.note) return 'letter'
  if (d.fx && d.fx !== 'auto' && FX.some((o) => o.id === d.fx)) return d.fx as Variant
  const p = d.pending ?? {}
  const top = (Object.entries(p) as [BeatKind, number][]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'miss'
  const pool: Variant[] = ({ miss: ['bloom', 'balloons', 'jar', 'fireworks', 'bubbles', 'garden'], hug: ['hug', 'hug', 'jar'], kiss: ['kiss', 'kiss', 'bubbles'], think: ['stars', 'planes', 'planes'], night: ['bloom', 'jar'] } as Record<BeatKind, Variant[]>)[top] ?? ['bloom']
  // Don't show the same one twice in a row.
  const last = localStorage.getItem('bubbles.lastBeatScene')
  const choices = pool.filter((v) => v !== last)
  const v = (choices.length ? choices : pool)[Math.floor(Math.random() * (choices.length || pool.length))]
  localStorage.setItem('bubbles.lastBeatScene', v)
  return v
}

const FLAVOR: Record<Variant, string> = {
  bloom: 'Your heart got a lot of love today',
  balloons: 'A whole sky of balloons, just for you',
  hug: 'Squeeeeeze 🤗',
  kiss: 'Mwah mwah mwah 😘',
  stars: 'You were on their mind',
  letter: 'They wrote you a little note 💌',
  jar: `Your jar is filling up`,
  planes: 'Love, flying your way ✈️',
  fireworks: 'Fireworks, just for you 🎆',
  bubbles: 'Pop pop pop 🫧',
  garden: 'They grew you a little garden 🌷',
}

export function BeatsPopup({ chatId, from, to, d, variant, preview, onClose }: { chatId: string; from: string; to?: string; d: BeatDoc; variant?: Variant; preview?: boolean; onClose: () => void }) {
  const [v] = useState<Variant>(() => variant ?? pickVariant(d))
  const [closing, setClosing] = useState(false)
  const total = pendingTotal(d)
  const name = preview ? (get().me?.displayName?.split(' ')[0] ?? 'You') : firstName(from)
  const c = useStore((s) => s.chats[chatId])
  const close = () => {
    if (closing) return
    setClosing(true)
    setTimeout(onClose, 380)
  }
  const Scene = { bloom: HeartBloom, balloons: Balloons, hug: Hug, kiss: Kisses, stars: Constellation, letter: null, jar: Jar, planes: Planes, fireworks: Fireworks, bubbles: HeartBubbles, garden: Garden }[v]
  return createPortal(
    <div className={`hb-overlay v-${v} ${closing ? 'out' : ''}`} onClick={(e) => e.target === e.currentTarget && close()}>
      <Twinkles />
      {Scene ? <Scene count={total} /> : <Letter note={d.note ?? ''} />}
      <div className="hb-card" role="dialog" aria-label="Heartbeats">
        <div className="hb-card-burst" aria-hidden>
          {Array.from({ length: 14 }, (_, i) => (
            <svg key={i} viewBox="0 0 100 92" style={{ '--a': `${(i / 14) * 360}deg`, '--d': `${90 + (i % 3) * 40}px`, animationDelay: `${0.95 + (i % 4) * 0.04}s`, width: 12 + (i % 3) * 5 } as React.CSSProperties}>
              <path d={HEART} fill={['#ff5c9a', '#ffd1e3', '#ff8fb8', '#ffd23f'][i % 4]} />
            </svg>
          ))}
        </div>
        <div className="hb-route" aria-label={`From ${name} to you`}>
          <div className="hb-who">
            <UserAvatar uid={from} size={46} />
            <small>{name}</small>
          </div>
          <div className="hb-path">
            <span className="hb-path-line" />
            {[0, 1, 2].map((i) => (
              <span key={i} className="hb-path-heart" style={{ animationDelay: `${1.4 + i * 0.55}s` }}>
                💗
              </span>
            ))}
          </div>
          <div className="hb-who">
            <UserAvatar uid={to ?? get().uid ?? ''} size={46} />
            <small>{preview && to ? firstName(to) : 'You'}</small>
          </div>
        </div>
        <div className="hb-eyebrow">{preview ? `👀 Preview: what ${firstName(to ?? '')} will see` : `💌 For you, from ${name}`}</div>
        <h2>{headline(name, d, total)}</h2>
        <p className="hb-flavor">{FLAVOR[v]}</p>
        <div className="hb-chips">
          {chips(d).map((b) => (
            <span key={b.id}>
              <i>{b.emoji}</i> <b>{b.n}</b> {b.n === 1 ? b.one : b.many}
            </span>
          ))}
        </div>
        {(d.away ?? 0) > 0 && (
          <div className="hb-away">
            💤 Sent while you were away{(d.away ?? 0) < total ? ` (${d.away} of ${total})` : ''}
          </div>
        )}
        <Timeline log={d.log} />
        {!preview && <PopStreak chatId={chatId} d={d} />}
        <p className="hb-meta">
          {rangeText(d)}
          {d.count} all time
        </p>
        {preview ? (
          <div className="hb-actions">
            <button className="btn primary" onClick={close}>
              Looks cute ✨
            </button>
          </div>
        ) : (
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
            Send love back 💗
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
        )}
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
      const r = get().route
      const here = r.view === 'chat' && r.id === chatId
      if (here && !d.note && !(d.away ?? 0)) {
        const kinds = (d.log ?? []).map((e) => e.k)
        const list = kinds.length ? kinds : (Array(Math.min(pendingTotal(d), 14)).fill('miss') as BeatKind[])
        const top = chips(d)
        liveHearts(list, `💗 ${firstName(otherMember(c))} sent you ${top.map((x) => `${x.n} ${x.n === 1 ? x.one : x.many}`).join(' + ')}`)
        void markBeatsSeen(chatId, otherMember(c), d).catch(() => {})
        return
      }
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
