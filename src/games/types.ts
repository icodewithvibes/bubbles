import type { ComponentType } from 'react'

/** What a move produces: the next state, whose turn it is ('*' = both may move), and the result if it ended. */
export interface Next<S> {
  state: S
  turn: string
  winner?: string | 'draw'
  /** Short line for the chat, e.g. "took a box" (optional). */
  note?: string
  /** Don't post a chat card for this move (e.g. a first flip or dart). */
  quiet?: boolean
}

export interface BoardProps<S> {
  state: S
  players: [string, string]
  me: string
  /** It's my move (and the game is still on). */
  canMove: boolean
  done: boolean
  /** Small, read-only rendering for the chat card. */
  mini?: boolean
  /** Make a move. The updater gets the freshest state (moves are transactions). Return null to cancel. */
  play: (update: (fresh: S) => Next<S> | null) => void
}

export interface GameDef<S = unknown> {
  id: string
  name: string
  emoji: string
  tagline: string
  /** Accent for the card and picker tile. */
  hue: number
  init(players: [string, string]): { state: S; turn: string }
  /** For simultaneous games (turn '*'): has this player already moved this round? */
  waiting?(state: S, me: string): boolean
  Board: ComponentType<BoardProps<S>>
  /** Illustrated thumbnail (160×110). */
  Thumb: ComponentType
  /** How to play, one step per line. */
  howTo: string[]
}

/** A game as stored in chats/{chatId}/games/{gameId}. State is JSON so the rules stay simple. */
export interface GameDoc {
  id: string
  kind: string
  players: [string, string]
  state: string
  turn: string
  status: 'playing' | 'done'
  winner: string | null
  moves: number
  by: string
  updatedAt?: unknown
}
