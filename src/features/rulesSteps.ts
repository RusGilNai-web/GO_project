import type { Color, Point } from '../api/types'
import type { BoardMark } from './match/Board'
import { parsePoint } from './match/coordinates'

export interface RulesStep {
  title: string
  text: string
  black: string
  white: string
  lastMove?: string
  preview?: { point: Point; color: Color }
  marks?: BoardMark[]
  dead?: string[]
  showTerritory?: boolean
}

const mark = (kind: BoardMark['kind']) => (name: string) => ({ point: parsePoint(name, 9), kind })

const endgame = {
  black: 'C6 D3 E5 E7 D4 E4 E6 D5 B6 C5 D2 B7 F6 F7 E8 C8 B8 E9 D9 D1 C2',
  white: 'G4 G7 F5 F4 E3 F3 G6 B4 B3 E2 F2 H5 H4 H6 F8 G8 H8 F9 H2 E1 J7',
}

export const rulesSteps: RulesStep[] = [
  {
    title: 'Первый ход',
    text: 'Камни ставят по очереди на свободные пересечения линий. В партии без форы начинают чёрные',
    black: 'C7',
    white: 'G3',
  },
  {
    title: 'Как поставить камень',
    text: 'Коснитесь точки для выбора и ещё раз для хода. Чтобы изменить выбор, коснитесь другой точки',
    black: 'C7',
    white: 'G3',
    preview: { point: parsePoint('C3', 9), color: 'black' },
  },
  {
    title: 'Группа камней',
    text: 'Камни одного цвета соединяются по линиям. Два белых в центре образуют группу',
    black: 'D6 D4',
    white: 'D5 E5',
  },
  {
    title: 'Свободы группы',
    text: 'Пустые точки по соседству называют свободами. У белой группы их четыре',
    black: 'D6 D4',
    white: 'D5 E5',
    marks: ['C5', 'E6', 'E4', 'F5'].map(mark('liberty')),
  },
  {
    title: 'Последняя свобода',
    text: 'У белых осталась одна свобода справа. Чёрные могут занять её и захватить группу',
    black: 'D6 D4 C5 E6 E4',
    white: 'D5 E5',
    marks: [mark('liberty')('F5')],
  },
  {
    title: 'Захват',
    text: 'Чёрные заняли последнюю свободу. Оба белых камня снимаются с доски',
    black: 'D6 D4 C5 E6 E4 F5',
    white: '',
    lastMove: 'F5',
  },
  {
    title: 'Ко',
    text: 'Чёрные только что захватили камень. Белым нельзя сразу взять его в ответ и повторить предыдущую позицию',
    black: 'D6 D4 C5 E5',
    white: 'E6 E4 F5',
    lastMove: 'E5',
    marks: [mark('ko')('D5')],
  },
  {
    title: 'Когда пасовать',
    text: 'Если полезных ходов больше нет, нажмите «Пас». Два паса подряд начинают подсчёт очков',
    ...endgame,
  },
  {
    title: 'Территория',
    text: 'Отметьте мёртвые группы крестиками. Квадраты показывают, какие точки принадлежат каждому игроку',
    ...endgame,
    dead: ['B4', 'B3'],
    showTerritory: true,
  },
  {
    title: 'Кто победил',
    text: 'Сложите живые камни и точки своей территории. Белые получают ещё и коми — здесь это 6,5 очка',
    ...endgame,
    dead: ['B4', 'B3'],
    showTerritory: true,
  },
]
