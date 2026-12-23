import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Color, GameState, Point } from '../../api/types'
import { Board, nearestPoint, toView, VIEW } from './Board'
import { formatPoint } from './coordinates'

const ZOOM = 2.4
const DRAG_THRESHOLD = 6

interface Props {
  game: GameState
  selected: Point | null
  /** Цвет полупрозрачного камня на выбранной точке, null — не показывать. */
  previewColor: Color | null
  zoomed?: boolean
  disabled: boolean
  /** Касание точки: первое выбирает, повторное подтверждает. */
  onPoint: (point: Point) => void
  onSelect: (point: Point) => void
}

const clampOffset = (value: number) => Math.min(0, Math.max(VIEW * (1 - ZOOM), value))

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

export function PlayableBoard({ game, selected, previewColor, zoomed = false, disabled, onPoint, onSelect }: Props) {
  const { size, stones, lastMove, scoring } = game
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; from: Point; moved: boolean } | null>(null)
  // Сдвиг увеличенной доски в координатах макета.
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 })

  // Масштаб меняется плавно, но при перетаскивании доска сразу следует за пальцем.
  const [settling, setSettling] = useState(true)

  useLayoutEffect(() => {
    setSettling(true)
    if (!zoomed) return
    const focus = selected ?? lastMove ?? { x: (size - 1) / 2, y: (size - 1) / 2 }
    setOffset({
      x: clampOffset(VIEW / 2 - toView(focus.x, size) * ZOOM),
      y: clampOffset(VIEW / 2 - toView(focus.y, size) * ZOOM),
    })
    // Центрируем только в момент приближения, дальше доску двигает игрок.
  }, [zoomed])

  const scale = zoomed ? ZOOM : 1
  const shift = zoomed ? offset : { x: 0, y: 0 }
  const unit = () => VIEW / frame.current!.clientWidth

  function handleDown(event: PointerEvent) {
    if (!event.isPrimary) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, from: shift, moved: false }
  }

  function handleMove(event: PointerEvent) {
    const start = drag.current
    if (!start || !event.isPrimary) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.hypot(dx, dy) > DRAG_THRESHOLD) start.moved = true
    if (start.moved && zoomed) {
      setSettling(false)
      setOffset({ x: clampOffset(start.from.x + dx * unit()), y: clampOffset(start.from.y + dy * unit()) })
    }
  }

  function handleUp(event: PointerEvent) {
    const start = drag.current
    drag.current = null
    if (!start || start.moved || disabled) return
    const box = frame.current!.getBoundingClientRect()
    onPoint(
      nearestPoint(
        ((event.clientX - box.left) * unit() - shift.x) / scale,
        ((event.clientY - box.top) * unit() - shift.y) / scale,
        size,
      ),
    )
  }

  function handleKey(event: KeyboardEvent) {
    if (disabled) return
    const arrow = arrows[event.key]
    if (arrow) {
      event.preventDefault()
      const from = selected ?? lastMove ?? { x: (size - 1) / 2, y: (size - 1) / 2 }
      const clamp = (value: number) => Math.min(size - 1, Math.max(0, value))
      onSelect({ x: clamp(from.x + arrow[0]), y: clamp(from.y + arrow[1]) })
    } else if (event.key === 'Enter' && selected) {
      onPoint(selected)
    }
  }

  return (
    <div
      ref={frame}
      role="application"
      tabIndex={0}
      aria-label={`Доска ${size}×${size}. ${selected ? `Выбрано ${formatPoint(selected, size)}` : 'Стрелки выбирают точку, Enter подтверждает'}`}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleUp}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={handleKey}
      className={`shared-board relative aspect-square w-full overflow-hidden rounded-lg bg-board select-none ${zoomed ? 'touch-none' : 'touch-manipulation'}`}
    >
      <div
        className={`absolute ${settling ? 'transition-[width,left,top] duration-240 ease-in-out' : ''}`}
        style={{
          width: `${scale * 100}%`,
          left: `${(shift.x / VIEW) * 100}%`,
          top: `${(shift.y / VIEW) * 100}%`,
        }}
      >
        <Board
          animated
          size={size}
          stones={stones}
          lastMove={lastMove}
          preview={selected && previewColor && { point: selected, color: previewColor }}
          dead={scoring?.dead}
          territory={scoring?.territory}
          className="w-full"
        />
      </div>
    </div>
  )
}
