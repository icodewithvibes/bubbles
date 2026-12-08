import { Checkers } from './checkers'
import { Darts } from './darts'
import { DotsBoxes } from './dots'
import { Flip } from './flip'
import { FourRow } from './fourrow'
import { Pairs } from './pairs'
import { Pebbles } from './pebbles'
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
  flip: Flip,
  pebbles: Pebbles,
  pairs: Pairs,
  darts: Darts,
}
export const GAME_LIST = Object.values(GAMES)
