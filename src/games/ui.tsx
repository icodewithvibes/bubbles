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
import { playMove, startGame, useGame } from './engine'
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
// Board window
// ---------------------------------------------------------------------------
function GameWindow({ chatId, gameId }: { chatId: string; gameId: string }) {
  const g = useGame(chatId, gameId)
  const c = useStore((s) => s.chats[chatId])
  useEndScreen(g, true)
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
  const [a, b] = g.players
  return (
    <Modal
      cls={`game-modal game-${def.id}`}
      title={
        <span className="game-title">
          <span className="game-emoji">{def.emoji}</span> {def.name}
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
      <div className="game-players" style={{ '--hue': def.hue } as React.CSSProperties}>
        {[a, b].map((p, i) => (
          <div key={p} className={`gp ${g.turn === p || (g.turn === '*' && g.status === 'playing') ? 'on' : ''} ${g.winner === p ? 'won' : ''} p${i + 1}`}>
            <UserAvatar uid={p} size={34} />
            <span>{firstName(p)}</span>
            {g.winner === p && <b>👑</b>}
          </div>
        ))}
      </div>
      <div className={`game-status ${canMove(g) ? 'go' : ''}`}>{statusText(g)}</div>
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
    <Modal cls="game-picker" title="Games">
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
      <div className="gpick-grid">
        {GAME_LIST.map((d) => (
          <button key={d.id} className="gpick-tile" style={{ '--hue': d.hue } as React.CSSProperties} disabled={!!busy || !vs} onClick={() => go(d.id)}>
            <span className="gpick-emoji">{d.emoji}</span>
            <b>{d.name}</b>
            <small>{busy === d.id ? 'Starting…' : d.tagline}</small>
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
        <span>{def.emoji}</span> {m.game!.note}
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
        <span className="gc-emoji">{def.emoji}</span>
        <b>{def.name}</b>
        <small>{m.game!.note}</small>
      </div>
      <div className="gc-board">{g ? <Board state={JSON.parse(g.state)} players={g.players} me={uid} canMove={false} done={g.status === 'done'} mini play={() => {}} /> : <div className="gc-ph" />}</div>
      <div className="gc-foot">
        {g ? statusText(g) : g === null ? 'Game unavailable' : 'Loading…'}
        <span className="gc-cta">{g && canMove(g) ? 'Play' : 'Open'}</span>
      </div>
    </button>
  )
}
