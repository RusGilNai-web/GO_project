import { useEffect, useState } from 'react'
import type { Color, GameState } from '../../api/types'
import { Avatar } from '../../components/Avatar'
import { formatNumber } from '../../format'
import { StoneMark } from '../../components/StoneMark'

function Clock({ game, color, active }: { game: GameState; color: Color; active: boolean }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [active])

  const spent = active ? Math.max(0, now - game.clockAt) : 0
  const seconds = Math.ceil(Math.max(0, game.clock![color] - spent) / 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  const mine = color === game.myColor
  return (
    <span
      role="timer"
      className={`type-compact ml-auto tabular-nums ${mine && active ? 'text-accent' : 'text-ink-secondary'}`}
    >
      {pad(Math.floor(seconds / 60))}:{pad(seconds % 60)}
    </span>
  )
}

interface Props {
  game: GameState
  color: Color
  /** Захваты из просматриваемой позиции: в записи партии часы и статус скрыты. */
  recordCaptures?: number
}

export function PlayerRow({ game, color, recordCaptures }: Props) {
  const player = game.players[color]
  const active = recordCaptures === undefined && game.phase === 'active' && game.toMove === color
  const myTurn = active && color === game.myColor
  const status = myTurn ? 'Ваш ход' : player.kind === 'bot' ? 'Думает…' : 'Ходит'

  return (
    <section aria-label={player.name} className="flex h-[46px] items-center gap-2">
      <Avatar
        size={44}
        kind={player.kind}
        avatar={player.avatar}
        className={myTurn ? 'bg-action text-accent' : 'bg-avatar text-ink-muted'}
      />
      <div className="flex h-full min-w-0 flex-col justify-between">
        <div className="flex items-center gap-2">
          <h2 className="type-section truncate">{player.name}</h2>
          {active && (
            <span
              key={status}
              className={`type-badge ${player.kind === 'bot' && !myTurn ? 'animate-thinking' : 'animate-appear'} shrink-0 rounded-md px-2 py-1 ${
                myTurn ? 'bg-action text-positive' : 'bg-selected text-ink-secondary'
              }`}
            >
              {status}
            </span>
          )}
        </div>
        <p className="type-caption flex items-center gap-1.5 text-ink-secondary">
          <StoneMark color={color} />
          Захвачено: {recordCaptures ?? game.captures[color]}
          {recordCaptures !== undefined && color === 'white' && <span>Коми {formatNumber(game.komi)}</span>}
        </p>
      </div>
      {game.clock && recordCaptures === undefined && <Clock game={game} color={color} active={active} />}
    </section>
  )
}
