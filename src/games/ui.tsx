// Game picker, the live chat card, the board window and the (very unkind) end screens.
import confetti from 'canvas-confetti'
import type * as React from 'react'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'

import { ms } from '@/kit/util.js'
import { firstName, nameOf, otherMember } from '@/lib/select'
import type { Chat, Message } from '@/lib/types'
import { closeModal, get, openModal, toast, useStore } from '@/store'
import { Modal, UserAvatar } from '@/components/ui'
import { collection, getDocs, query, where } from 'firebase/firestore'

import { db } from '@/lib/firebase'
import { postMessage } from '@/services/session'
import { playMove, startGame, useGame } from './engine'
import { GamesIcon } from './art'
import { GAME_LIST, GAMES } from './registry'
import type { GameDoc } from './types'

const me = () => get().uid ?? ''
const opponentOf = (g: GameDoc) => (g.players[0] === me() ? g.players[1] : g.players[0])

function statusText(g: GameDoc) {
  const uid = me()
  if (g.status === 'done') {
    if (g.winner === 'draw') return "It's a draw 🤝"
    if (g.winner === uid) return 'You won 👑'
    if (g.players.includes(uid)) return 'You took the L 🤡'
    return `${firstName(g.winner ?? '')} won 👑`
  }
  if (!g.players.includes(uid)) return `${firstName(g.players[0])} vs ${firstName(g.players[1])}`
  const def = GAMES[g.kind]
  const state = JSON.parse(g.state)
  if (g.turn === '*') return def?.waiting?.(state, uid) ? `Waiting for ${firstName(opponentOf(g))}…` : 'Your move!'
  return g.turn === uid ? 'Your turn' : `${firstName(g.turn)}'s turn`
}

const canMove = (g: GameDoc) => g.status === 'playing' && g.players.includes(me()) && (g.turn === me() || g.turn === '*')

// ---------------------------------------------------------------------------
// End screens. Winners get a parade, losers get laughed at.
// ---------------------------------------------------------------------------
const BRAGS = ['Built different.', 'Too easy. Next.', 'Bow down. 👑', 'Screenshot it. Frame it.', 'They never stood a chance.', 'Clean sweep. No notes.', 'Certified winner. 🏆']
const ROASTS = [
  'Skill issue.',
  'Maybe try Go Fish next time. 🐟',
  'Even the board felt bad for you.',
  'Uninstall? Kidding… mostly.',
  'That was painful to watch.',
  'L + ratio + no crown. 🤡',
  "You'll get 'em next time. (You won't.)",
  'Was your screen off or something?',
  'Respectfully: how?',
  'Rematch? Your funeral.',
]
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

const SEEN = 'bubbles.gameEnds'
const seenEnds = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(SEEN) || '[]')
  } catch {
    return []
  }
}
function claimEnd(id: string) {
  const s = seenEnds()
  if (s.includes(id)) return false
  localStorage.setItem(SEEN, JSON.stringify([...s, id].slice(-200)))
  return true
}

type Outcome = 'win' | 'lose' | 'draw'

export function EndScreen({ outcome, game, vs, onDone }: { outcome: Outcome; game: string; vs: string; onDone: () => void }) {
  const [line] = useState(() => (outcome === 'win' ? pick(BRAGS) : outcome === 'lose' ? pick(ROASTS) : 'Nobody wins. Nobody loses. Boring.'))
  useEffect(() => {
    if (outcome === 'win') {
      const end = Date.now() + 2600
      const gold = ['#ffd60a', '#ffcc00', '#ff9f0a', '#fff3b0', '#ffffff']
      ;(function frame() {
        confetti({ particleCount: 6, angle: 60, spread: 70, origin: { x: 0, y: 0.75 }, colors: gold, zIndex: 2100 })
        confetti({ particleCount: 6, angle: 120, spread: 70, origin: { x: 1, y: 0.75 }, colors: gold, zIndex: 2100 })
        if (Date.now() < end) requestAnimationFrame(frame)
      })()
      confetti({ particleCount: 160, spread: 120, startVelocity: 45, origin: { y: 0.45 }, colors: gold, zIndex: 2100 })
    }
    const t = setTimeout(onDone, outcome === 'lose' ? 6500 : 5500)
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onDone()
    document.addEventListener('keydown', key)
    return () => {
      clearTimeout(t)
      document.removeEventListener('keydown', key)
    }
  }, [outcome, onDone])
  return (
    <div className={`gend gend-${outcome}`} onClick={onDone} role="alert">
      {outcome === 'lose' && (
        <div className="gend-rain" aria-hidden>
          {Array.from({ length: 34 }, (_, i) => (
            <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.22}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s`, fontSize: `${22 + (i % 4) * 10}px` }}>
              {['😂', '🤡', '🤣', '💀', '🫵'][i % 5]}
            </span>
          ))}
        </div>
      )}
      <div className="gend-card">
        {outcome === 'win' && <div className="gend-crown">👑</div>}
        {outcome === 'lose' && <div className="gend-clown">🫵😂</div>}
        <h1>{outcome === 'win' ? 'YOU WON' : outcome === 'lose' ? 'HAHA LOSER 🤡' : 'DRAW'}</h1>
        <p className="gend-line">{line}</p>
        <p className="gend-sub">
          {game} vs {vs}
        </p>
        <small>Tap to close</small>
      </div>
    </div>
  )
}

function showEnd(g: GameDoc) {
  const uid = me()
  if (!g.players.includes(uid) || g.status !== 'done') return
  if (!claimEnd(g.id)) return
  const outcome: Outcome = g.winner === 'draw' ? 'draw' : g.winner === uid ? 'win' : 'lose'
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  let gone = false
  const done = () => {
    if (gone) return
    gone = true
    root.unmount()
    host.remove()
  }
  root.render(<EndScreen outcome={outcome} game={GAMES[g.kind]?.name ?? 'Game'} vs={nameOf(opponentOf(g))} onDone={done} />)
}

/** Fire the end screen once per device when a game you played finishes (recently). */
function useEndScreen(g: GameDoc | null | undefined, always: boolean) {
  useEffect(() => {
    if (!g || g.status !== 'done' || document.hidden) return
    const at = ms((g as GameDoc & { updatedAt?: unknown }).updatedAt as never)
    if (!always && at && Date.now() - at > 15 * 60e3) return
    showEnd(g)
  }, [g, always])
}

// ---------------------------------------------------------------------------
// Head-to-head record between me and one other person in a chat.
// ---------------------------------------------------------------------------
interface Record3 {
  w: number
  l: number
  d: number
}
function useRecord(chatId: string, vs: string) {
  const [rec, setRec] = useState<{ all: Record3; kind: Record<string, Record3> } | null>(null)
  useEffect(() => {
    if (!vs) return
    let live = true
    getDocs(query(collection(db, 'chats', chatId, 'games'), where('status', '==', 'done')))
      .then((snap) => {
        const uid = me()
        const all = { w: 0, l: 0, d: 0 }
        const kind: Record<string, Record3> = {}
        snap.forEach((d) => {
          const g = d.data() as GameDoc
          if (!g.players?.includes(uid) || !g.players.includes(vs)) return
          const k = (kind[g.kind] ??= { w: 0, l: 0, d: 0 })
          const key = g.winner === 'draw' ? 'd' : g.winner === uid ? 'w' : 'l'
          all[key]++
          k[key]++
        })
        if (live) setRec({ all, kind })
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [chatId, vs])
  return rec
}

const NUDGED = 'bubbles.gameNudges'
function nudgeLeft(gameId: string) {
  try {
    const m = JSON.parse(localStorage.getItem(NUDGED) || '{}') as Record<string, number>
    return Math.max(0, (m[gameId] ?? 0) + 5 * 60e3 - Date.now())
  } catch {
    return 0
  }
}
async function nudge(c: Chat, g: GameDoc) {
  if (nudgeLeft(g.id)) return toast('You just nudged them. Give them a minute 😅')
  try {
    const m = JSON.parse(localStorage.getItem(NUDGED) || '{}') as Record<string, number>
    m[g.id] = Date.now()
    localStorage.setItem(NUDGED, JSON.stringify(m))
  } catch {
    /* storage full: nudge anyway */
  }
  await postMessage(c, { game: { id: g.id, kind: g.kind, note: 'nudged you 👉 your turn' }, label: `🎮 ${GAMES[g.kind]?.name ?? 'Game'}: your turn 👉` })
  toast('Nudged 👉')
}

const HOW_SEEN = 'bubbles.gameHowSeen'
function HowTo({ kind, onClose }: { kind: string; onClose: () => void }) {
  const def = GAMES[kind]
  const Thumb = def.Thumb
  return (
    <div className="game-how" role="dialog" aria-label={`How to play ${def.name}`}>
      <div className="gh-art">
        <Thumb />
      </div>
      <h3>How to play</h3>
      <ol>
        {def.howTo.map((l, i) => (
          <li key={i} style={{ animationDelay: `${i * 70}ms` }}>
            {l}
          </li>
        ))}
      </ol>
      <button className="btn primary" onClick={onClose}>
        Got it
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Versus header: both players' profile pictures, one on each side.
// ---------------------------------------------------------------------------
/** Each player's colour (their pieces), so the photo ring matches the board. */
const SIDE: Record<string, [string, string]> = {
  ttt: ['#ff453a', '#0a84ff'],
  four: ['#ff3b30', '#ffd60a'],
  dots: ['#ff375f', '#0a84ff'],
  checkers: ['#e0241b', '#2c2c30'],
  flip: ['#1b1b1f', '#f4f4f0'],
  pairs: ['#ff375f', '#0a84ff'],
  darts: ['#ff5c9a', '#4dc3ff'],
  pebbles: ['#ff9f43', '#30d158'],
  rps: ['#30d158', '#bf5af2'],
}
export const sideColor = (kind: string, i: number) => SIDE[kind]?.[i] ?? `hsl(${GAMES[kind]?.hue ?? 210} 85% 58%)`

function Crown() {
  return (
    <svg viewBox="0 0 40 26" className="vs-crown" aria-hidden>
      <path d="M3 22 L5 6 L13 14 L20 2 L27 14 L35 6 L37 22 Z" fill="#ffd23f" stroke="#a87600" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="20" cy="3" r="2.4" fill="#ff4d6d" />
      <circle cx="5" cy="6" r="2" fill="#4dc3ff" />
      <circle cx="35" cy="6" r="2" fill="#4dc3ff" />
      <path d="M8 18 H32" stroke="#fff" strokeOpacity=".5" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export function Versus({ g }: { g: GameDoc }) {
  const uid = me()
  const live = g.status === 'playing'
  return (
    <div className="vs">
      {g.players.map((p, i) => {
        const on = live && (g.turn === p || g.turn === '*')
        const won = g.winner === p
        const lost = g.status === 'done' && g.winner && g.winner !== 'draw' && !won
        return (
          <div key={p} className={`vs-p p${i + 1} ${on ? 'on' : ''} ${won ? 'won' : ''} ${lost ? 'lost' : ''}`} style={{ '--pc': sideColor(g.kind, i) } as React.CSSProperties}>
            <div className="vs-av">
              {won && <Crown />}
              <span className="vs-ring" />
              <UserAvatar uid={p} size={64} />
              <span className="vs-chip" />
            </div>
            <b>{p === uid ? 'You' : firstName(p)}</b>
            <small>{won ? 'Winner!' : lost ? 'Lost' : on ? (g.turn === '*' ? 'Picking…' : p === uid ? 'Your turn' : 'Their turn') : live ? 'Waiting' : 'Draw'}</small>
          </div>
        )
      })}
      <div className="vs-mid" aria-hidden>
        <svg viewBox="0 0 60 60">
          <path d="M34 4 L14 34 H28 L24 56 L46 24 H32 Z" fill="#ffd23f" stroke="#a87600" strokeWidth="2" strokeLinejoin="round" />
        </svg>
        <span>VS</span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Board window
// ---------------------------------------------------------------------------
function GameWindow({ chatId, gameId }: { chatId: string; gameId: string }) {
  const g = useGame(chatId, gameId)
  const c = useStore((s) => s.chats[chatId])
  useEndScreen(g, true)
  const [how, setHow] = useState<boolean | null>(null)
  useEffect(() => {
    if (!g || how !== null) return
    const seen: string[] = JSON.parse(localStorage.getItem(HOW_SEEN) || '[]')
    if (!seen.includes(g.kind) && g.status === 'playing') {
      localStorage.setItem(HOW_SEEN, JSON.stringify([...seen, g.kind]))
      setHow(true)
    } else setHow(false)
  }, [g, how])
  if (g === undefined)
    return (
      <Modal cls="game-modal" title="Loading…">
        <div className="game-loading" />
      </Modal>
    )
  if (!g || !c)
    return (
      <Modal cls="small" title="Game">
        <p className="game-gone">This game isn't available.</p>
      </Modal>
    )
  const def = GAMES[g.kind]
  const Board = def.Board
  const uid = me()
  const playing = g.players.includes(uid)
  return (
    <Modal
      cls={`game-modal game-${def.id}`}
      label={def.name}
      title={
        <span className="game-title">
          <span className="game-title-art">
            <def.Thumb />
          </span>{" "}
          {def.name}
          <button className="game-help" onClick={() => setHow(!how)} aria-label="How to play" title="How to play">
            ?
          </button>
        </span>
      }
      foot={
        g.status === 'done' && playing ? (
          <>
            <button className="btn" onClick={closeModal}>
              Close
            </button>
            <button
              className="btn primary"
              onClick={async () => {
                try {
                  const id = await startGame(c, g.kind, opponentOf(g))
                  openGame(c.id, id)
                } catch {
                  toast("Couldn't start a rematch", 'error')
                }
              }}
            >
              Rematch 🔁
            </button>
          </>
        ) : undefined
      }
    >
      <Versus g={g} />
      <div className={`game-status ${canMove(g) ? 'go' : ''}`}>
        {statusText(g)}
        {playing && g.status === 'playing' && !canMove(g) && (
          <button className="game-nudge" onClick={() => nudge(c, g)}>
            Nudge 👉
          </button>
        )}
      </div>
      {how && <HowTo kind={g.kind} onClose={() => setHow(false)} />}
      <div className="game-board">
        <Board
          state={JSON.parse(g.state)}
          players={g.players}
          me={uid}
          canMove={canMove(g)}
          done={g.status === 'done'}
          play={(update) => playMove(c, g.id, update)}
        />
      </div>
    </Modal>
  )
}

export const openGame = (chatId: string, gameId: string) => openModal(<GameWindow key={gameId} chatId={chatId} gameId={gameId} />)

// ---------------------------------------------------------------------------
// Picker
// ---------------------------------------------------------------------------
function Picker({ c }: { c: Chat }) {
  const uid = me()
  const others = c.members.filter((m) => m !== uid)
  const [vs, setVs] = useState(c.type === 'dm' ? otherMember(c) : others.length === 1 ? others[0] : '')
  const [busy, setBusy] = useState('')
  const rec = useRecord(c.id, vs)
  const go = async (kind: string) => {
    if (!vs) return toast('Pick who to play first')
    setBusy(kind)
    try {
      const id = await startGame(c, kind, vs)
      openGame(c.id, id)
    } catch {
      toast("Couldn't start that game", 'error')
      setBusy('')
    }
  }
  return (
    <Modal
      cls="game-picker"
      label="Games"
      title={
        <span className="game-title">
          <GamesIcon /> Games
        </span>
      }
    >
      {c.type === 'group' && (
        <div className="gpick-vs">
          <span>Play against</span>
          <div>
            {others.map((u) => (
              <button key={u} className={vs === u ? 'on' : ''} onClick={() => setVs(u)}>
                <UserAvatar uid={u} size={26} />
                {firstName(u)}
              </button>
            ))}
          </div>
        </div>
      )}
      {vs && rec && rec.all.w + rec.all.l + rec.all.d > 0 && (
        <div className="gpick-h2h">
          <div className={rec.all.w > rec.all.l ? 'lead' : ''}>
            <UserAvatar uid={me()} size={30} />
            <b>{rec.all.w}</b>
            <span>You</span>
          </div>
          <small>{rec.all.w === rec.all.l ? 'All square' : rec.all.w > rec.all.l ? "You're ahead 😎" : `${firstName(vs)} leads 😤`}{rec.all.d ? ` · ${rec.all.d} draw${rec.all.d > 1 ? 's' : ''}` : ''}</small>
          <div className={rec.all.l > rec.all.w ? 'lead' : ''}>
            <UserAvatar uid={vs} size={30} />
            <b>{rec.all.l}</b>
            <span>{firstName(vs)}</span>
          </div>
        </div>
      )}
      <div className="gpick-grid">
        {GAME_LIST.map((d) => (
          <button key={d.id} className="gpick-tile" data-agent="game-tile" style={{ '--hue': d.hue } as React.CSSProperties} disabled={!!busy || !vs} onClick={() => go(d.id)}>
            <span className="gpick-art">
              <d.Thumb />
            </span>
            <b>{d.name}</b>
            <small>{busy === d.id ? 'Starting…' : d.tagline}</small>
            {rec?.kind[d.id] && (
              <em className="gpick-rec" title="Your record vs them">
                {rec.kind[d.id].w}–{rec.kind[d.id].l}
                {rec.kind[d.id].d ? `–${rec.kind[d.id].d}` : ''}
              </em>
            )}
          </button>
        ))}
      </div>
      <p className="gpick-note">{vs ? `${firstName(vs)} gets a card in the chat and plays on their turn.` : 'Choose someone to challenge.'}</p>
    </Modal>
  )
}

export function openGamePicker(c: Chat) {
  if (c.members.length < 2) return toast('Games need someone else in the chat')
  openModal(<Picker c={c} />)
}

// ---------------------------------------------------------------------------
// Chat card. Only the newest card of a game is live; older ones are one-liners.
// ---------------------------------------------------------------------------
export function GameCard({ m, latest }: { m: Message; latest: boolean }) {
  const chatId = useStore((s) => s.msgChatId) ?? ''
  const def = GAMES[m.game!.kind]
  if (!def) return <div className="bubble">🎮 Game</div>
  if (!latest)
    return (
      <button className="game-line" onClick={() => openGame(chatId, m.game!.id)}>
        <span className="game-line-art">
          <def.Thumb />
        </span>{" "}
        {m.game!.note}
      </button>
    )
  return <LiveCard chatId={chatId} m={m} />
}

function LiveCard({ chatId, m }: { chatId: string; m: Message }) {
  const g = useGame(chatId, m.game!.id)
  useEndScreen(g, false)
  const def = GAMES[m.game!.kind]
  const Board = def.Board
  const uid = me()
  const lost = g?.status === 'done' && g.winner && g.winner !== 'draw' && g.winner !== uid && g.players.includes(uid)
  return (
    <button className={`game-card ${g && canMove(g) ? 'go' : ''} ${lost ? 'lost' : ''}`} style={{ '--hue': def.hue } as React.CSSProperties} onClick={() => openGame(chatId, m.game!.id)}>
      <div className="gc-head">
        <span className="gc-art">
          <def.Thumb />
        </span>
        <b>{def.name}</b>
        <small>{m.game!.note}</small>
      </div>
      {g && (
        <div className="gc-vs">
          {g.players.map((p, i) => (
            <span key={p} className={`gc-face ${g.status === 'playing' && (g.turn === p || g.turn === '*') ? 'on' : ''} ${g.winner === p ? 'won' : ''}`} style={{ '--pc': sideColor(g.kind, i) } as React.CSSProperties}>
              <UserAvatar uid={p} size={26} />
              <small>{p === uid ? 'You' : firstName(p)}</small>
            </span>
          ))}
          <em>vs</em>
        </div>
      )}
      <div className="gc-board">{g ? <Board state={JSON.parse(g.state)} players={g.players} me={uid} canMove={false} done={g.status === 'done'} mini play={() => {}} /> : <div className="gc-ph" />}</div>
      <div className="gc-foot">
        {g ? statusText(g) : g === null ? 'Game unavailable' : 'Loading…'}
        <span className="gc-cta">{g && canMove(g) ? 'Play' : 'Open'}</span>
      </div>
    </button>
  )
}
