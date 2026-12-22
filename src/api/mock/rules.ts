import type { BoardSize, Color, MoveError, Point, Scoring } from '../types'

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

/** Связная область одинаковых точек и то, с чем она граничит. */
function region(stones: Stones, start: number, size: BoardSize) {
  const members = new Set([start])
  const borders = new Set<Color | null>()
  for (const index of members) {
    for (const next of neighbours(index, size)) {
      if (stones[next] === stones[start]) members.add(next)
      else borders.add(stones[next]!)
    }
  }
  return { members, borders }
}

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
    const { members, borders } = region(next, neighbour, size)
    if (borders.has(null)) continue
    for (const member of members) next[member] = null
    captured += members.size
  }
  if (!region(next, index, size).borders.has(null)) return { error: 'suicide' }
  if (previous && next.every((stone, i) => stone === previous[i])) return { error: 'ko' }
  return { stones: next, captured }
}

/** Мёртвыми отмечают всю группу сразу. */
export function toggleGroup(stones: Stones, dead: number[], index: number, size: BoardSize) {
  if (!stones[index]) return dead
  const { members } = region(stones, index, size)
  return dead.includes(index) ? dead.filter((i) => !members.has(i)) : [...dead, ...members]
}

/** Китайский подсчёт: живые камни и территория, белым добавляется коми. */
export function countScore(
  stones: Stones,
  dead: number[],
  size: BoardSize,
  komi: number,
): Pick<Scoring, 'territory' | 'score'> {
  const alive = stones.map((stone, i) => (dead.includes(i) ? null : stone))
  const territory: Stones = alive.map(() => null)
  const seen = new Set<number>()
  alive.forEach((stone, i) => {
    if (stone || seen.has(i)) return
    const { members, borders } = region(alive, i, size)
    const owner = borders.size === 1 ? [...borders][0]! : null
    for (const member of members) {
      seen.add(member)
      territory[member] = owner
    }
  })
  const side = (color: Color, bonus: number) => {
    const count = (list: Stones) => list.filter((stone) => stone === color).length
    const living = count(alive)
    const points = count(territory)
    return { stones: living, points, komi: bonus, total: living + points + bonus }
  }
  return { territory, score: { black: side('black', 0), white: side('white', komi) } }
}
