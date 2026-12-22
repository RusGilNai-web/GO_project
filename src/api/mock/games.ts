import { parsePoint } from '../../features/match/coordinates'
import type { BoardSize, Color, GameState, RecordFrame } from '../types'
import { countScore } from './rules'

const KOMI = 6.5

export function placeStones(size: BoardSize, black: string, white: string) {
  const stones: (Color | null)[] = Array(size * size).fill(null)
  const place = (list: string, color: Color) => {
    for (const name of list.split(' ').filter(Boolean)) {
      const { x, y } = parsePoint(name, size)
      stones[y * size + x] = color
    }
  }
  place(black, 'black')
  place(white, 'white')
  return stones
}

const base = {
  captures: { black: 0, white: 0 },
  komi: KOMI,
  minutes: null,
  clock: null,
  clockAt: Date.now(),
  phase: 'active',
  canUndo: true,
  opponentPassed: false,
  incoming: null,
  connection: 'online',
  lastMoveAgo: '2 часа назад',
  scoring: null,
  result: null,
} as const

const people = (black: string, white: string): GameState['players'] => ({
  black: { name: black, kind: 'human' },
  white: { name: white, kind: 'human' },
})

const wide = placeStones(
  19,
  'D16 E16 G16 H16 D15 F14 E13 D12 J14 L15 O16 P14 Q15 R13 H8 K9 M9 N9 L8 P7 Q6 P5 O4 R4 R3 D3 G3',
  'E15 F15 G15 H15 E14 D13 G13 F12 H11 N15 O15 P15 Q14 P13 Q12 K10 L10 M8 N7 O7 N5 O6 Q4 F4 G5 H4 F2',
)

/** Чёрные и белые ходы законченной партии по порядку. */
const endgame = {
  black: 'C6 D3 E5 E7 D4 E4 E6 D5 B6 C5 D2 B7 F6 F7 E8 C8 B8 E9 D9 D1 C2',
  white: 'G4 G7 F5 F4 E3 F3 G6 B4 B3 E2 F2 H5 H4 H6 F8 G8 H8 F9 H2 E1 J7',
}
const endStones = placeStones(9, endgame.black, endgame.white)
const endDead = ['B4', 'B3'].map((name) => {
  const { x, y } = parsePoint(name, 9)
  return y * 9 + x
})
const endScoring = {
  dead: endDead,
  ...countScore(endStones, endDead, 9, KOMI),
  myConfirmed: false,
  opponent: 'waiting',
} as const

export function endgameFrames(): RecordFrame[] {
  const black = endgame.black.split(' ')
  const white = endgame.white.split(' ')
  const moves = black.flatMap((name, i) => [name, white[i]!])
  const captures = { black: 0, white: 0 }
  const frames: RecordFrame[] = [{ stones: placeStones(9, '', ''), lastMove: null, captures }]
  moves.forEach((name, i) => {
    const turn = Math.floor(i / 2) + 1
    frames.push({
      stones: placeStones(9, black.slice(0, turn).join(' '), white.slice(0, i % 2 ? turn : turn - 1).join(' ')),
      lastMove: parsePoint(name, 9),
      captures,
    })
  })
  // Два паса в конце не меняют позицию, но входят в число ходов.
  const last = { ...frames.at(-1)!, lastMove: null }
  return [...frames, last, last]
}

function finished(id: string, opponent: string, date: string, margin: number): GameState {
  return {
    ...base,
    id,
    size: 19,
    stones: wide,
    players: people('Александр', opponent),
    myColor: 'black',
    toMove: 'black',
    moveNumber: 187,
    lastMove: null,
    phase: 'finished',
    result: {
      winner: margin > 0 ? 'black' : 'white',
      reason: 'score',
      margin: Math.abs(margin),
      date,
      rematchOffered: false,
    },
  }
}

/** Партии с позициями из макета. */
export const demoGames: GameState[] = [
  {
    ...base,
    id: 'aleksandr',
    size: 19,
    stones: wide,
    players: people('Артём', 'Александр'),
    myColor: 'black',
    toMove: 'black',
    moveNumber: 59,
    lastMove: parsePoint('F2', 19),
    captures: { black: 2, white: 2 },
    minutes: 10,
    clock: { black: 496_000, white: 462_000 },
  },
  {
    ...base,
    id: 'darya',
    size: 9,
    stones: placeStones(9, 'C6 D3 E5 E7 D4 E4 E6 D5 B6', 'G4 G7 F5 F4 E3 F3 G6 B4 B3'),
    players: people('Александр', 'Дарья'),
    myColor: 'black',
    toMove: 'black',
    moveNumber: 19,
    lastMove: parsePoint('B3', 9),
    lastMoveAgo: 'Вчера',
  },
  {
    ...base,
    id: 'bot',
    size: 13,
    stones: placeStones(13, 'D10 K10 F4 L8 E6 C9 E8 F7 H6', 'K4 D4 H3 L6 C8 D8 D7 G5'),
    players: { black: { name: 'Артём', kind: 'human' }, white: { name: 'Бот · 8 кю', kind: 'bot' } },
    myColor: 'black',
    toMove: 'white',
    moveNumber: 18,
    lastMove: parsePoint('H6', 13),
    lastMoveAgo: '22 октября',
  },
  {
    ...base,
    id: 'scoring',
    size: 9,
    stones: endStones,
    players: people('Александр', 'Дарья'),
    myColor: 'black',
    toMove: 'black',
    moveNumber: 45,
    lastMove: null,
    phase: 'scoring',
    scoring: endScoring,
    lastMoveAgo: '5 минут назад',
  },
  {
    ...base,
    id: 'won',
    size: 9,
    stones: endStones,
    players: people('Александр', 'Дарья'),
    myColor: 'black',
    toMove: 'black',
    moveNumber: 45,
    lastMove: null,
    phase: 'finished',
    scoring: endScoring,
    result: { winner: 'black', reason: 'score', margin: 0.5, date: '24 октября', rematchOffered: false },
  },
  finished('mikhail', 'Михаил', '23 октября', -3.5),
  finished('alina', 'Алина', '21 октября', 5.5),
]

export function newGame(
  id: string,
  size: BoardSize,
  players: GameState['players'],
  myColor: Color,
  minutes: number | null,
  handicap: number,
): GameState {
  const handicapPoints = {
    9: ['G7', 'C3', 'G3', 'C7'],
    13: ['K10', 'D4', 'K4', 'D10'],
    19: ['Q16', 'D4', 'Q4', 'D16'],
  }[size]
  return {
    ...base,
    id,
    size,
    stones: placeStones(size, handicapPoints.slice(0, handicap).join(' '), ''),
    players,
    myColor,
    // При форе камни чёрных уже стоят, начинают белые.
    toMove: handicap ? 'white' : 'black',
    moveNumber: 1,
    lastMove: null,
    canUndo: false,
    komi: KOMI,
    minutes,
    clock: minutes ? { black: minutes * 60_000, white: minutes * 60_000 } : null,
    lastMoveAgo: 'Только что',
  }
}
