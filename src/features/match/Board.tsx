import { useState } from 'react'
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
  /** Показывать постановку и снятие камней. Первая позиция всегда появляется целиком. */
  animated?: boolean
  /** Индексы камней, которые нужно коротко выделить как одну группу. */
  accent?: readonly number[]
  className?: string
}

type Stones = Props['stones']
type Preview = NonNullable<Props['preview']>

interface Changes {
  stones: Stones
  preview: Preview | null
  /** Камни, появившиеся с последней позицией. */
  fresh: Set<number>
  /** Снятые камни: ещё рисуются, пока исчезают. */
  gone: { index: number; color: Color }[]
  gonePreview: Preview | null
}

const samePreview = (a: Preview | null, b: Preview | null) =>
  a === b || (a !== null && b !== null && a.point.x === b.point.x && a.point.y === b.point.y && a.color === b.color)

/** Сравнивает позицию с предыдущей, чтобы двигались только изменившиеся камни. */
function useChanges(stones: Stones, preview: Preview | null, animated: boolean): Changes {
  const [shown, setShown] = useState<Changes>({ stones, preview, fresh: new Set(), gone: [], gonePreview: null })
  const sameStones =
    shown.stones === stones || (shown.stones.length === stones.length && stones.every((color, i) => color === shown.stones[i]))
  if (sameStones && samePreview(shown.preview, preview)) return shown

  const next: Changes = { ...shown, stones, preview, gonePreview: null }
  if (!sameStones) {
    next.fresh = new Set()
    next.gone = []
    if (animated && shown.stones.length === stones.length) {
      stones.forEach((color, index) => {
        const before = shown.stones[index]!
        if (color === before) return
        if (color) next.fresh.add(index)
        if (before) next.gone.push({ index, color: before })
      })
    }
  }
  if (animated && shown.preview && !samePreview(shown.preview, preview)) {
    const { x, y } = shown.preview.point
    // Если на месте выбора встал камень, полупрозрачный просто сменяется им.
    if (!stones[y * Math.sqrt(stones.length) + x]) next.gonePreview = shown.preview
  }
  setShown(next)
  return next
}

export function Board({
  size, stones, lastMove, preview = null, dead = [], territory, marks = [], animated = false, accent = [], className,
}: Props) {
  const { fresh, gone, gonePreview } = useChanges(stones, preview, animated)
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
      {gone.map(({ index, color }) => (
        <circle
          key={`gone-${index}-${color}`}
          cx={at(index % size)}
          cy={at(Math.floor(index / size))}
          r={stone / 2 - 0.25}
          data-captured={fresh.size > 0 || undefined}
          className={`stone-out ${color === 'black' ? 'fill-stone-black' : 'fill-stone-white'}`}
        />
      ))}
      {stones.map((color, i) =>
        color ? (
          <circle
            key={`${i}-${color}`}
            data-fresh={fresh.has(i) || undefined}
            cx={at(i % size)}
            cy={at(Math.floor(i / size))}
            r={stone / 2 - 0.25}
            strokeWidth={0.5}
            opacity={dead.includes(i) ? 0.6 : undefined}
            vectorEffect="non-scaling-stroke"
            className={`${accent.includes(i) ? 'stone-accent' : 'stone'} ${color === 'black' ? 'fill-stone-black' : 'fill-stone-white stroke-board-grid'}`}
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
            className={animated ? `animate-appear [animation-duration:140ms] ${stones[i] === 'black' ? 'stroke-stone-white' : 'stroke-stone-black'}` : stones[i] === 'black' ? 'stroke-stone-white' : 'stroke-stone-black'}
          />
        )
      })}
      {territory?.map((owner, i) => {
        if (!owner || dead.includes(i)) return null
        const side = stone * 0.27
        return (
          <rect
            key={`${i}-${owner}`}
            x={at(i % size) - side / 2}
            y={at(Math.floor(i / size)) - side / 2}
            width={side}
            height={side}
            rx={1}
            className={`${animated ? 'animate-appear [animation-duration:200ms]' : ''} ${owner === 'black' ? 'fill-stone-black' : 'fill-stone-white'}`}
          />
        )
      })}
      {marks.map(({ point, kind }) => {
        const [x, y, r] = [at(point.x), at(point.y), 8.5]
        return (
          <g key={`${x}-${y}`} fill="none" strokeWidth={2.2} className={`${animated ? 'animate-appear' : ''} ${kind === 'ko' ? 'stroke-negative' : 'stroke-accent'}`}>
            <circle cx={x} cy={y} r={r} />
            {kind === 'ko' && <path d={`M${x - r * 0.7} ${y + r * 0.7}l${r * 1.4} ${-r * 1.4}`} />}
          </g>
        )
      })}
      {lastMove && lastColor && (
        <circle
          key={`${lastMove.x}-${lastMove.y}`}
          cx={at(lastMove.x)}
          cy={at(lastMove.y)}
          r={stone * 0.2 - 0.9}
          strokeWidth={1.8}
          fill="none"
          className={`${animated ? 'last-move' : ''} ${lastColor === 'black' ? 'stroke-stone-white' : 'stroke-stone-black'}`}
        />
      )}
      {gonePreview && <PreviewStone key={keyOf(gonePreview.point)} size={size} {...gonePreview} className="preview-out" />}
      {preview && <PreviewStone key={`${keyOf(preview.point)}-now`} size={size} {...preview} className={animated ? 'preview' : ''} />}
    </svg>
  )
}

const keyOf = ({ x, y }: Point) => `${x}-${y}`

function PreviewStone({ size, point, color, className }: Preview & { size: BoardSize; className: string }) {
  return (
    <g opacity={0.5}>
      <circle
        cx={toView(point.x, size)}
        cy={toView(point.y, size)}
        r={geometry[size].stone / 2}
        className={`${className} ${color === 'black' ? 'fill-stone-black' : 'fill-stone-white'}`}
      />
    </g>
  )
}
