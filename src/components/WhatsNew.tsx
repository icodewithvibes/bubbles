// "What's new" popup. Patterns adapted from 21st.dev: a staggered bento grid
// (kokonutd/bento-grid), a mouse-tracking glow border card
// (themeocean/3d-animated-tilt-dynamic-glow-card) and a shimmer headline.
import { motion } from 'motion/react'
import { useRef, type ReactNode } from 'react'

import { closeModal, get, openModal } from '@/store'
import { Ic } from './ui'

export const APP_VERSION = '2.6.0'

interface Note {
  icon: string
  title: string
  text: ReactNode
  wide?: boolean
  hue: number
}

const NOTES: Note[] = [
  {
    icon: '💗',
    hue: 330,
    title: 'Heartbeats',
    text: (
      <>
        Tap the <b>heart</b> at the top of a chat to send <b>miss you</b>, <b>hugs</b>, <b>kisses</b> and more, even when they're offline. Hold it to send lots. When they come back, they get a cute surprise showing everything they missed while they were away.
      </>
    ),
    wide: true,
  },
  {
    icon: '🎯',
    hue: 45,
    title: '4 new games',
    text: (
      <>
        <b>Flip</b>, <b>Pebbles</b>, <b>Pairs</b> and <b>Darts</b>. Every game has new art, a how-to, and your win/loss record against each person.
      </>
    ),
  },
  {
    icon: '👉',
    hue: 210,
    title: 'Nudge',
    text: <>Taking forever on their turn? Open the game and tap <b>Nudge</b>.</>,
  },
  {
    icon: '🎄',
    hue: 0,
    title: 'Christmas, faster',
    text: <>The Christmas theme runs much smoother and looks festive inside chats too. You may have been… forced. 🎁</>,
    wide: true,
  },
]
function GlowCard({ note, i }: { note: Note; i: number }) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <motion.div
      ref={ref}
      className={`wn-card ${note.wide ? 'wide' : ''}`}
      style={{ ['--h' as string]: note.hue, animationDelay: `${0.1 + i * 0.06}s` }}
      onPointerMove={(e) => {
        const el = ref.current
        if (!el) return
        const r = el.getBoundingClientRect()
        el.style.setProperty('--mx', `${e.clientX - r.left}px`)
        el.style.setProperty('--my', `${e.clientY - r.top}px`)
      }}
    >
      <span className="wn-icon">{note.icon}</span>
      <b>{note.title}</b>
      <p>{note.text}</p>
    </motion.div>
  )
}

function WhatsNew() {
  return (
    <motion.div
      className="modal wn"
      role="dialog"
      aria-modal="true"

    >
      <div className="wn-hero">
        <div className="wn-aurora" aria-hidden />
        <button className="icon-btn sm wn-close" onClick={closeModal} aria-label="Close">
          <Ic name="x" />
        </button>
        <span className="wn-badge">v{APP_VERSION}</span>
        <h2 className="wn-title">What's new in Bubbles</h2>
        <p className="wn-sub">The biggest update yet, rebuilt from the ground up.</p>
      </div>
      <div className="wn-grid">
        {NOTES.map((n, i) => (
          <GlowCard key={n.title} note={n} i={i} />
        ))}
      </div>
      <div className="wn-foot">
        <button className="btn btn-primary wn-go" onClick={closeModal}>
          Let's go
        </button>
      </div>
    </motion.div>
  )
}

export const openPatchNotes = () => openModal(<WhatsNew />)

const SEEN_KEY = 'bubbles.seenVersion'
export function maybeShowPatchNotes() {
  let seen = ''
  try {
    seen = localStorage.getItem(SEEN_KEY) ?? ''
    localStorage.setItem(SEEN_KEY, APP_VERSION)
  } catch {
    /* private mode */
  }
  if (!get().me || seen === APP_VERSION) return
  if (!get().modal) openPatchNotes()
}
