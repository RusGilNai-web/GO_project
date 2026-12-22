import type { Color, GameState } from '../../api/types'
import { StoneMark } from '../../components/StoneMark'
import { formatNumber, formatSide } from '../../format'

const nameOf = (game: GameState, color: Color) => (color === game.myColor ? 'Вы' : game.players[color].name)

/** Две колонки над доской во время подсчёта. */
export function ScoreColumns({ game }: { game: GameState }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      {(['black', 'white'] as const).map((color) => {
        const side = game.scoring!.score[color]
        return (
          <div key={color} className="flex flex-col gap-1">
            <p className="type-small-strong flex h-6 items-center gap-1.5">
              <StoneMark color={color} className="size-4.5" />
              <span className="truncate">{nameOf(game, color)}</span>
            </p>
            <p className="type-page">{formatNumber(side.total)}</p>
            <p className="type-caption text-ink-secondary">{formatSide(side)}</p>
            {side.komi > 0 && <p className="type-caption text-ink-secondary">+ {formatNumber(side.komi)} коми</p>}
          </div>
        )
      })}
    </div>
  )
}

/** Строки под доской в итоге партии. */
export function ScoreRows({ game }: { game: GameState }) {
  return (
    <div className="flex flex-col gap-1.5">
      {(['black', 'white'] as const).map((color) => {
        const side = game.scoring!.score[color]
        return (
          <div key={color} className="flex h-9.5 items-center gap-2">
            <StoneMark color={color} className="size-4.5" />
            <div className="min-w-0 flex-1">
              <p className="type-small-strong truncate">{nameOf(game, color)}</p>
              <p className="type-caption text-ink-secondary">
                {formatSide(side)}
                {side.komi > 0 && ` + ${formatNumber(side.komi)} коми`}
              </p>
            </div>
            <p className="type-compact">{formatNumber(side.total)}</p>
          </div>
        )
      })}
    </div>
  )
}
