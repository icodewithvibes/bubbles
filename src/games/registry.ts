import { Checkers } from './checkers'
import { DotsBoxes } from './dots'
import { FourRow } from './fourrow'
import { RockPaperScissors } from './rps'
import { TicTacToe } from './tictactoe'
import type { GameDef } from './types'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAMES: Record<string, GameDef<any>> = {
  ttt: TicTacToe,
  four: FourRow,
  dots: DotsBoxes,
  checkers: Checkers,
  rps: RockPaperScissors,
}
export const GAME_LIST = Object.values(GAMES)
