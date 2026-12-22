import { parsePoint } from '../../features/match/coordinates'
import type { BoardSize, Color, GameState } from '../types'

function position(size: BoardSize, black: string, white: string) {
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
  clock: null,
  clockAt: Date.now(),
  phase: 'active',
  canUndo: true,
  lastMoveAgo: '2 часа назад',
} as const

/** Партии с позициями из макета (App Screens → «Партия · ход и управление»). */
export const demoGames: GameState[] = [
  {
    ...base,
    id: 'aleksandr',
    size: 19,
    stones: position(
      19,
      'D16 E16 G16 H16 D15 F14 E13 D12 J14 L15 O16 P14 Q15 R13 H8 K9 M9 N9 L8 P7 Q6 P5 O4 R4 R3 D3 G3',
      'E15 F15 G15 H15 E14 D13 G13 F12 H11 N15 O15 P15 Q14 P13 Q12 K10 L10 M8 N7 O7 N5 O6 Q4 F4 G5 H4 F2',
    ),
    players: {
      black: { name: 'Артём', kind: 'human' },
      white: { name: 'Александр', kind: 'human' },
    },
    myColor: 'black',
    toMove: 'black',
    moveNumber: 59,
    lastMove: parsePoint('F2', 19),
    captures: { black: 2, white: 2 },
    clock: { black: 496_000, white: 462_000 },
  },
  {
    ...base,
    id: 'darya',
    size: 9,
    stones: position(9, 'C6 D3 E5 E7 D4 E4 E6 D5 B6', 'G4 G7 F5 F4 E3 F3 G6 B4 B3'),
    players: {
      black: { name: 'Александр', kind: 'human' },
      white: { name: 'Дарья', kind: 'human' },
    },
    myColor: 'black',
    toMove: 'black',
    moveNumber: 19,
    lastMove: parsePoint('B3', 9),
  },
  {
    ...base,
    id: 'bot',
    size: 13,
    stones: position(13, 'D10 K10 F4 L8 E6 C9 E8 F7 H6', 'K4 D4 H3 L6 C8 D8 D7 G5'),
    players: {
      black: { name: 'Артём', kind: 'human' },
      white: { name: 'Бот · 8 кю', kind: 'bot' },
    },
    myColor: 'black',
    toMove: 'white',
    moveNumber: 18,
    lastMove: parsePoint('H6', 13),
  },
  {
    ...base,
    id: 'new',
    size: 9,
    stones: position(9, '', ''),
    players: {
      black: { name: 'Александр', kind: 'human' },
      white: { name: 'Дарья', kind: 'human' },
    },
    myColor: 'black',
    toMove: 'black',
    moveNumber: 1,
    lastMove: null,
    canUndo: false,
  },
]
