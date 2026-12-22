import type { BoardSize, Color, Point } from '../../api/types'

/** Доска рисуется в координатах макета: 351 × 351. */
export const VIEW = 351

const geometry = {
  9: { margin: 22.977, stone: 36.175, stars: [2, 4, 6] },
  13: { margin: 17.109, stone: 24.443, stars: [3, 6, 9] },
  19: { margin: 17.108, stone: 15.643, stars: [3, 9, 15] },
} as const

const stepOf = (size: BoardSize) => (VIEW - 2 * geometry[size].margin) / (size - 1)

export const toView = (index: number, size: BoardSize) => geometry[size].margin + index * stepOf(size)

/** Ближайшее пересечение к точке в координатах доски. */
export function nearestPoint(viewX: number, viewY: number, size: BoardSize): Point {
  const snap = (value: number) =>
    Math.min(size - 1, Math.max(0, Math.round((value - geometry[size].margin) / stepOf(size))))
  return { x: snap(viewX), y: snap(viewY) }
}

export interface BoardMark {
  point: Point
  kind: 'liberty' | 'ko'
}

interface Props {
  size: BoardSize
  stones: (Color | null)[]
  lastMove?: Point | null
  preview?: { point: Point; color: Color } | null
  /** Индексы мёртвых камней: полупрозрачные с крестом. */
  dead?: readonly number[]
  territory?: readonly (Color | null)[]
  marks?: BoardMark[]
  className?: string
}

export function Board({ size, stones, lastMove, preview, dead = [], territory, marks = [], className }: Props) {
  const { margin, stone, stars } = geometry[size]
  const at = (index: number) => toView(index, size)
  const lines = Array.from({ length: size }, (_, i) => at(i))
  const starPoints = stars
    .flatMap((x) => stars.map((y) => ({ x, y })))
    // На 9×9 и 13×13 отмечены углы и центр, на 19×19 — все девять точек.
    .filter(({ x, y }) => size === 19 || (x === stars[1]) === (y === stars[1]))
  const lastColor = lastMove && stones[lastMove.y * size + lastMove.x]

  return (
    <svg viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden className={`block bg-board ${className ?? ''}`}>
      <path
        d={lines.map((p) => `M${margin} ${p}H${VIEW - margin}M${p} ${margin}V${VIEW - margin}`).join('')}
        className="stroke-board-grid"
        strokeLinecap="square"
      />
      {starPoints.map(({ x, y }) => (
        <circle key={`${x}-${y}`} cx={at(x)} cy={at(y)} r={2.5} className="fill-board-grid" />
      ))}
      {stones.map((color, i) =>
        color ? (
          <circle
            key={i}
            cx={at(i % size)}
            cy={at(Math.floor(i / size))}
            r={stone / 2 - 0.25}
            strokeWidth={0.5}
            opacity={dead.includes(i) ? 0.6 : undefined}
            vectorEffect="non-scaling-stroke"
            className={color === 'black' ? 'fill-stone-black' : 'fill-stone-white stroke-board-grid'}
          />
        ) : null,
      )}
      {dead.map((i) => {
        const [x, y, half] = [at(i % size), at(Math.floor(i / size)), stone * 0.24]
        return (
          <path
            key={i}
            d={`M${x - half} ${y - half}l${half * 2} ${half * 2}m0 ${-half * 2}l${-half * 2} ${half * 2}`}
            strokeWidth={1.5}
            strokeLinecap="round"
            className={stones[i] === 'black' ? 'stroke-stone-white' : 'stroke-stone-black'}
          />
        )
      })}
      {territory?.map((owner, i) => {
        if (!owner || dead.includes(i)) return null
        const side = stone * 0.27
        return (
          <rect
            key={i}
            x={at(i % size) - side / 2}
            y={at(Math.floor(i / size)) - side / 2}
            width={side}
            height={side}
            rx={1}
            className={owner === 'black' ? 'fill-stone-black' : 'fill-stone-white'}
          />
        )
      })}
      {marks.map(({ point, kind }) => {
        const [x, y, r] = [at(point.x), at(point.y), 8.5]
        return (
          <g key={`${x}-${y}`} fill="none" strokeWidth={2.2} className={kind === 'ko' ? 'stroke-negative' : 'stroke-accent'}>
            <circle cx={x} cy={y} r={r} />
            {kind === 'ko' && <path d={`M${x - r * 0.7} ${y + r * 0.7}l${r * 1.4} ${-r * 1.4}`} />}
          </g>
        )
      })}
      {lastMove && lastColor && (
        <circle
          cx={at(lastMove.x)}
          cy={at(lastMove.y)}
          r={stone * 0.2 - 0.9}
          strokeWidth={1.8}
          fill="none"
          className={lastColor === 'black' ? 'stroke-stone-white' : 'stroke-stone-black'}
        />
      )}
      {preview && (
        <circle
          cx={at(preview.point.x)}
          cy={at(preview.point.y)}
          r={stone / 2}
          opacity={0.5}
          className={preview.color === 'black' ? 'fill-stone-black' : 'fill-stone-white'}
        />
      )}
    </svg>
  )
}
