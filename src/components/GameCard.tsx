import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { GameState } from '../api/types'
import { Board } from '../features/match/Board'
import { formatNumber } from '../format'
import { Avatar } from './Avatar'
import { Icon } from './Icon'
import { StoneMark } from './StoneMark'

function Detail({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <span className="flex size-4.5 shrink-0 items-center justify-center">{icon}</span>
      <span className="pt-px">{children}</span>
    </li>
  )
}

function describe(game: GameState) {
  if (game.result) {
    const won = game.result.winner === game.myColor
    const reasons = { score: '', resign: won ? 'Соперник сдался' : 'Вы сдались', timeout: 'По времени' }
    return {
      badge: won ? 'Победа' : 'Поражение',
      tone: won ? 'bg-action text-positive' : 'bg-negative-bg text-negative',
      outcome: reasons[game.result.reason] || `${won ? '+' : '−'}${formatNumber(game.result.margin!)} очка`,
    }
  }
  if (game.phase === 'scoring') return { badge: 'Подсчёт', tone: 'bg-selected text-ink-muted' }
  return game.toMove === game.myColor
    ? { badge: 'Ваш ход', tone: 'bg-action text-positive' }
    : { badge: 'Ход соперника', tone: 'bg-selected text-ink-muted' }
}

export const gameLink = (game: GameState) =>
  game.phase === 'finished' ? `/history/${game.id}` : game.phase === 'scoring' ? `/games/${game.id}/scoring` : `/games/${game.id}`

export function GameCard({ game, action }: { game: GameState; action?: string }) {
  const opponent = game.players[game.myColor === 'black' ? 'white' : 'black']
  const { badge, tone, outcome } = describe(game)
  return (
    <Link to={gameLink(game)} className="flex flex-col rounded-2xl border border-line-card bg-card p-4 active:bg-card-pressed">
      <span className="flex items-center gap-2">
        <Avatar size={40} kind={opponent.kind} avatar={opponent.avatar} />
        <span className="type-action flex-1 truncate">{opponent.name}</span>
        <span className={`type-badge rounded-full px-2.5 py-1 ${tone}`}>{badge}</span>
      </span>
      <span className="mt-5 flex items-center gap-3">
        <span className="w-45 min-w-0 shrink overflow-hidden rounded-xl bg-board p-[2.5px]">
          <Board size={game.size} stones={game.stones} className="w-full" />
        </span>
        <ul className="type-caption flex shrink-0 flex-col gap-3">
          <Detail icon={<Icon name="grid" size={24.9} />}>
            Доска {game.size}×{game.size}
          </Detail>
          {game.result ? (
            <>
              <Detail icon={<Icon name="calendar" size={21.3} stroke={1.5} />}>{game.result.date}</Detail>
              <Detail icon={<Icon name="trophy" size={18.7} stroke={1.5} />}>{outcome}</Detail>
            </>
          ) : (
            <>
              <Detail icon={<StoneMark color={game.myColor} />}>Ваши камни</Detail>
              <Detail icon={<Icon name="clock" size={24.9} />}>
                Последний ход
                <span className="mt-0.5 block text-ink-muted">{game.lastMoveAgo}</span>
              </Detail>
            </>
          )}
        </ul>
      </span>
      {action && (
        <span className="type-caption mt-4 flex items-center justify-center gap-1 border-t border-line-subtle pt-3 text-accent">
          {action}
          <Icon name="arrow" size={16} />
        </span>
      )}
    </Link>
  )
}
