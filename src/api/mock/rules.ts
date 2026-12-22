import type { BoardSize, Color, MoveError, Point } from '../types'

type Stones = (Color | null)[]

export const opposite = (color: Color): Color => (color === 'black' ? 'white' : 'black')

function neighbours(index: number, size: BoardSize) {
  const x = index % size
  const result: number[] = []
  if (x > 0) result.push(index - 1)
  if (x < size - 1) result.push(index + 1)
  if (index >= size) result.push(index - size)
  if (index < size * (size - 1)) result.push(index + size)
  return result
}

function group(stones: Stones, start: number, size: BoardSize) {
  const members = new Set([start])
  let hasLiberty = false
  for (const index of members) {
    for (const next of neighbours(index, size)) {
      if (stones[next] === null) hasLiberty = true
      else if (stones[next] === stones[start]) members.add(next)
    }
  }
  return { members, hasLiberty }
}

/** Правила для заглушки сервера: захват, запрет самоубийства, ко. */
export function applyMove(
  stones: Stones,
  size: BoardSize,
  point: Point,
  color: Color,
  previous: Stones | null,
): { stones: Stones; captured: number } | { error: MoveError } {
  const index = point.y * size + point.x
  if (stones[index] !== null) return { error: 'occupied' }

  const next = [...stones]
  next[index] = color
  let captured = 0
  for (const neighbour of neighbours(index, size)) {
    if (next[neighbour] !== opposite(color)) continue
    const { members, hasLiberty } = group(next, neighbour, size)
    if (hasLiberty) continue
    for (const member of members) next[member] = null
    captured += members.size
  }
  if (!group(next, index, size).hasLiberty) return { error: 'suicide' }
  if (previous && next.every((stone, i) => stone === previous[i])) return { error: 'ko' }
  return { stones: next, captured }
}
