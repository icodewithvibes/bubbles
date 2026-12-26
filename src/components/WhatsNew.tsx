// "What's new" popup. Patterns adapted from 21st.dev: a staggered bento grid
// (kokonutd/bento-grid), a mouse-tracking glow border card
// (themeocean/3d-animated-tilt-dynamic-glow-card) and a shimmer headline.
import { motion } from 'motion/react'
import { useRef, type ReactNode } from 'react'

import { closeModal, get, openModal } from '@/store'
import { Ic } from './ui'

export const APP_VERSION = '2.21.0'

interface Note {
  icon: string
  title: string
  text: ReactNode
  wide?: boolean
  hue: number
}

const NOTES: Note[] = [
  {
    icon: '⏩',
    hue: 205,
    title: 'Time-lapse',
    text: <>Choose <b>Time-lapse</b> in the camera to turn eight seconds into one silent second. On a video in chat, tap the timer to watch at <b>4×</b>, <b>8×</b>, then normal speed. Videos load when you tap play.</>,
    wide: true,
  },
  {
    icon: '🤫',
    hue: 330,
    title: 'Smoother videos, faster sending',
    text: <>Videos record smoothly again, and photos and videos send faster. The camera’s secret effects now have a <b>✨ switch</b>. It starts off, so turn it on to play. We’re still not saying which moves work.</>,
    wide: true,
  },
  {
    icon: '⏱️',
    hue: 45,
    title: 'Camera self-timer',
    text: (
      <>
        Tap the <b>timer</b> next to the shutter to pick 3 or 10 seconds, then prop your phone up and get in the shot. Works for photos and videos. Tap the countdown to cancel.
      </>
    ),
    wide: true,
  },
  {
    icon: '⚡',
    hue: 204,
    title: 'Faster chats',
    text: (
      <>
        Going back to a chat you just had open shows it instantly. Autocorrect gets ready in the background, photos load as you scroll, and only messages that actually changed get redrawn.
      </>
    ),
    wide: true,
  },
  {
    icon: '📍',
    hue: 10,
    title: 'Live location',
    text: (
      <>
        Tap the <b>pin</b> next to the message box to share where you are for 15 minutes, 1 hour or 8 hours, or just send it once. Friends see you move on a map and can open it in Maps for directions. Tap <b>Stop sharing</b> anytime. It updates while Bubbles is open on your phone.
      </>
    ),
    wide: true,
  },
  {
    icon: '📱',
    hue: 220,
    title: 'Bubbles on your iPhone',
    text: <>In Safari, tap <b>Share → Add to Home Screen</b>. Bubbles then opens full screen with its own icon, and you can turn on real notifications that show on your lock screen, even when it's closed.</>,
    wide: true,
  },
  {
    icon: '✍️',
    hue: 150,
    title: 'Smarter autocorrect',
    text: (
      <>
        Catches twice as many real typos: swapped letters like <b>whta</b>, missed keys like <b>thwt</b>, dropped letters like <b>excitd</b> and sound-alikes like <b>reconize</b>. It reads the word before, so <b>i thik</b> becomes <b>i think</b>. Slang, names and real words are still never touched. Tap <b>Undo</b> or press <b>Backspace</b> to keep your spelling.
      </>
    ),
    wide: true,
  },
  {
    icon: '🖱️',
    hue: 210,
    title: 'Remote control during calls',
    text: <>While sharing a screen, choose <b>Offer control</b> or <b>Request control</b> to open Chrome Remote Desktop together. It uses a one-time code and the owner’s approval. End access in Google, even if you hang up here.</>,
    wide: true,
  },
  {
    icon: '❄️',
    hue: 350,
    title: 'Christmas calls and chats',
    text: <>Multicolor lights frame both cameras. Your draggable preview now shows the whole picture, even in landscape. In <b>Settings → Theme</b>, pick multicolor or warm white tree lights and turn Holiday peeks on or off.</>,
    wide: true,
  },
  {
    icon: '🖥️',
    hue: 210,
    title: 'New: Sharper screen sharing',
    text: (
      <>
        Use the quality menu beside screen share. <b>Sharp</b> targets 1440p at 60 fps. Choose <b>Text</b> for up to 4K at 30 fps, <b>Motion</b> for video or <b>Saver</b> on slower connections. The corner badge shows what you’re receiving.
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
      aria-label="What's new in Bubbles"
      data-agent="modal"
      data-agent-kind="whats-new"

    >
      <div className="wn-hero">
        <div className="wn-aurora" aria-hidden />
        <button className="icon-btn sm wn-close" onClick={closeModal} aria-label="Close" data-agent="modal-close">
          <Ic name="x" />
        </button>
        <span className="wn-badge">v{APP_VERSION}</span>
        <h2 className="wn-title">What's new in Bubbles</h2>
        <p className="wn-sub">Time-lapse videos and faster scrolling.</p>
      </div>
      <div className="wn-grid">
        {NOTES.map((n, i) => (
          <GlowCard key={n.title} note={n} i={i} />
        ))}
      </div>
      <div className="wn-foot">
        <button className="btn btn-primary wn-go" data-agent="whats-new-done" onClick={closeModal}>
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
  if (!get().me || seen === APP_VERSION || seen === '2.20.0' || seen.startsWith('2.16.')) return
  if (!get().modal) openPatchNotes()
}
