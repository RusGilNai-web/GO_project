/** Состояние доски в примере. Пересечения перечислены через пробел: «C7 G3». */
export interface RulesPosition {
  black: string
  white: string
  lastMove?: string
  /** Полупрозрачный чёрный камень на выбранной точке. */
  preview?: string
  liberties?: string
  ko?: string
  dead?: string
  showTerritory?: boolean
  /** Камни, которые коротко выделяются как одна группа. */
  accent?: string
}

/** Следующий кадр: через `wait` мс после прошлого меняется то, что перечислено. */
type Frame = Partial<RulesPosition> & { wait: number }

export interface RulesStep {
  title: string
  text: string
  start: RulesPosition
  frames: Frame[]
}

const endgame = {
  black: 'C6 D3 E5 E7 D4 E4 E6 D5 B6 C5 D2 B7 F6 F7 E8 C8 B8 E9 D9 D1 C2',
  white: 'G4 G7 F5 F4 E3 F3 G6 B4 B3 E2 F2 H5 H4 H6 F8 G8 H8 F9 H2 E1 J7',
}

export const rulesSteps: RulesStep[] = [
  {
    title: 'Первый ход',
    text: 'Камни ставят по очереди на свободные пересечения линий. В партии без форы начинают чёрные',
    start: { black: '', white: '' },
    frames: [
      { wait: 300, black: 'C7' },
      { wait: 680, white: 'G3' },
    ],
  },
  {
    title: 'Как поставить камень',
    text: 'Коснитесь точки для выбора и ещё раз для хода. Чтобы изменить выбор, коснитесь другой точки',
    start: { black: 'C7', white: 'G3' },
    frames: [
      { wait: 500, preview: 'C3' },
      { wait: 1000, black: 'C7 C3', preview: undefined },
    ],
  },
  {
    title: 'Группа камней',
    text: 'Камни одного цвета соединяются по линиям. Два белых в центре образуют группу',
    start: { black: 'D6 D4', white: '' },
    frames: [
      { wait: 400, white: 'D5' },
      { wait: 400, white: 'D5 E5' },
      { wait: 400, accent: 'D5 E5' },
    ],
  },
  {
    title: 'Свободы группы',
    text: 'Пустые точки по соседству называют свободами. У белой группы их четыре',
    start: { black: 'D6 D4', white: 'D5 E5' },
    frames: [
      { wait: 400, liberties: 'C5' },
      { wait: 125, liberties: 'C5 E6' },
      { wait: 125, liberties: 'C5 E6 F5' },
      { wait: 125, liberties: 'C5 E6 F5 E4' },
    ],
  },
  {
    title: 'Последняя свобода',
    text: 'У белых осталась одна свобода справа. Чёрные могут занять её и захватить группу',
    start: { black: 'D6 D4', white: 'D5 E5' },
    frames: [
      { wait: 400, black: 'D6 D4 C5' },
      { wait: 280, black: 'D6 D4 C5 E6' },
      { wait: 280, black: 'D6 D4 C5 E6 E4' },
      { wait: 280, liberties: 'F5' },
    ],
  },
  {
    title: 'Захват',
    text: 'Чёрные заняли последнюю свободу. Оба белых камня снимаются с доски',
    start: { black: 'D6 D4 C5 E6 E4', white: 'D5 E5' },
    frames: [
      { wait: 500, black: 'D6 D4 C5 E6 E4 F5', lastMove: 'F5' },
      { wait: 255, white: '' },
    ],
  },
  {
    title: 'Ко',
    text: 'Чёрные только что захватили камень. Белым нельзя сразу взять его в ответ и повторить предыдущую позицию',
    start: { black: 'D6 D4 C5', white: 'E6 E4 F5 D5' },
    frames: [
      { wait: 500, black: 'D6 D4 C5 E5', lastMove: 'E5' },
      { wait: 255, white: 'E6 E4 F5' },
      { wait: 300, ko: 'D5' },
    ],
  },
  {
    title: 'Когда пасовать',
    text: 'Если полезных ходов больше нет, нажмите «Пас». Два паса подряд начинают подсчёт очков',
    start: endgame,
    frames: [],
  },
  {
    title: 'Территория',
    text: 'Отметьте мёртвые группы крестиками. Квадраты показывают, какие точки принадлежат каждому игроку',
    start: endgame,
    frames: [
      { wait: 500, dead: 'B4 B3' },
      { wait: 400, showTerritory: true },
    ],
  },
  {
    title: 'Кто победил',
    text: 'Сложите живые камни и точки своей территории. Белые получают ещё и коми — здесь это 6,5 очка',
    start: { ...endgame, dead: 'B4 B3', showTerritory: true },
    frames: [],
  },
]
