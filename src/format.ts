import type { GameSettings, SideScore } from './api/types'

/** plural(3, 'камень', 'камня', 'камней') → «камня» */
export function plural(count: number, one: string, few: string, many: string) {
  const tens = count % 100
  const units = count % 10
  if (tens >= 11 && tens <= 14) return many
  if (units === 1) return one
  return units >= 2 && units <= 4 ? few : many
}

export const formatNumber = (value: number) => value.toLocaleString('ru-RU')

export const formatPoints = (value: number) =>
  `${formatNumber(value)} ${Number.isInteger(value) ? plural(value, 'очко', 'очка', 'очков') : 'очка'}`

export const formatSeconds = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export const formatTime = (minutes: number | null) => (minutes ? `${minutes} мин` : 'Без времени')

export function formatHandicap(handicap: GameSettings['handicap'], separator = ' · ') {
  if (!handicap) return 'Без форы'
  const { stones, to } = handicap
  return `${stones} ${plural(stones, 'камень', 'камня', 'камней')}${separator}${to === 'me' ? 'мне' : 'сопернику'}`
}

export const formatColor = (color: GameSettings['color']) =>
  ({ random: 'Случайно', black: 'Чёрные', white: 'Белые' })[color]

export const formatSide = ({ stones, points }: SideScore) =>
  `${stones} ${plural(stones, 'камень', 'камня', 'камней')} + ${points} ${plural(points, 'пункт', 'пункта', 'пунктов')}`
