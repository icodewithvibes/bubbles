// "What's new" popup. Patterns adapted from 21st.dev: a staggered bento grid
// (kokonutd/bento-grid), a mouse-tracking glow border card
// (themeocean/3d-animated-tilt-dynamic-glow-card) and a shimmer headline.
import { motion } from 'motion/react'
import { useRef, type ReactNode } from 'react'

import { closeModal, get, openModal } from '@/store'
import { Ic } from './ui'

export const APP_VERSION = '2.12.0'

interface Note {
  icon: string
  title: string
  text: ReactNode
  wide?: boolean
  hue: number
}

const NOTES: Note[] = [
  {
    icon: '❄️',
    hue: 350,
    title: 'Christmas in the mountains',
    text: <>Cranberry glass, fresh snow and a village that lights up after dark. Pick <b>Christmas</b> in Settings. Chats also do less work on every edit, reaction and typing update, whatever theme you use.</>,
    wide: true,
  },
  {
    icon: '✍️',
    hue: 150,
    title: 'New: Smart autocorrect',
    text: (
      <>
        Typos fix themselves as you type, even messy ones (<b>oblysusly</b> → <b>obviously</b>). It <b>never touches</b> slang like idc or ngl, names, links, @mentions, or real words, and it won't turn your swears into ducks. Didn't want it? Hit <b>Backspace</b> or tap <b>Undo</b>, and that word stays yours for good. Turn it off in Settings.
      </>
    ),
    wide: true,
  },
  {
    icon: '🖥️',
    hue: 210,
    title: 'New: Share your screen',
    text: (
      <>
        On a video call, tap the <b>screen</b> button to show them your screen, <b>with sound</b>, in sharp <b>1080p</b> at a smooth <b>60 fps</b>. Your camera stays on beside it. Watching? Go <b>full screen</b>, scroll or pinch to <b>zoom in</b> on small text, and see live quality in the corner. You'll even see a ✓ when they can see your screen. Tap <b>pop out</b> to keep them in a little window on top of everything while you share.
      </>
    ),
    wide: true,
  },
  {
    icon: '💗',
    hue: 330,
    title: 'New: Heartbeats',
    text: (
      <>
        A way to say <b>I miss you</b> without writing a message. Open a chat with someone and tap the <b>heart</b> at the top. Send a <b>miss you</b>, a <b>hug</b>, a <b>kiss</b> or a <b>thinking of you</b>. Tap once, or <b>hold</b> to send a whole bunch.
      </>
    ),
    wide: true,
  },
  {
    icon: '💤',
    hue: 280,
    title: 'Works while they’re away',
    text: <>Busy, at school, or offline? Your hearts wait for them. The next time they open Bubbles, they get a cute surprise showing everything you sent while they were gone.</>,
  },
  {
    icon: '🎆',
    hue: 20,
    title: 'Pick their surprise',
    text: <>Choose what they’ll see: a love jar, heart fireworks, paper planes, bubbles, a garden and more. Tap <b>Preview</b> to watch it first. You can add a little <b>love note</b> too.</>,
  },
  {
    icon: '🔥',
    hue: 25,
    title: 'Heartbeat streaks',
    text: <>Send each other at least one heartbeat every day to grow your <b>streak</b>. Miss a day and it starts over.</>,
  },
  {
    icon: '💞',
    hue: 300,
    title: 'Same time!',
    text: <>If you both send one within a minute of each other, you get a special surprise. Already in the chat? Their hearts fly straight in, no popup.</>,
  },
  {
    icon: '🎮',
    hue: 140,
    title: '9 games to play together',
    text: (
      <>
        Tap the <b>controller</b> next to GIF. New: <b>Flip</b>, <b>Pebbles</b>, <b>Pairs</b> and <b>Darts</b>. Both players' photos face off on each side. See your record against each person, and <b>Nudge</b> them when it's their turn.
      </>
    ),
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
