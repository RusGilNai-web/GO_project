import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { api } from '../api'
import type { GameState } from '../api/types'
import { Avatar } from '../components/Avatar'
import { ButtonLink } from '../components/Button'
import { Icon } from '../components/Icon'
import { StoneMark } from '../components/StoneMark'
import { Board } from '../features/match/Board'

function Detail({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <span className="flex size-4.5 shrink-0 items-center justify-center">{icon}</span>
      <span className="pt-px">{children}</span>
    </li>
  )
}

function ContinueCard({ game }: { game: GameState }) {
  const opponent = game.players[game.myColor === 'black' ? 'white' : 'black']
  return (
    <Link
      to={`/games/${game.id}`}
      className="flex flex-col rounded-2xl border border-line-card bg-card p-4 active:bg-card-pressed"
    >
      <span className="flex items-center gap-2">
        <Avatar kind={opponent.kind} />
        <span className="type-action flex-1 truncate">{opponent.name}</span>
        <span
          className={`type-badge rounded-full px-2.5 py-1 ${
            game.toMove === game.myColor ? 'bg-action text-positive' : 'bg-selected text-ink-secondary'
          }`}
        >
          {game.toMove === game.myColor ? 'Ваш ход' : 'Ход соперника'}
        </span>
      </span>
      <span className="mt-5 flex items-center gap-3">
        <span className="w-45 min-w-0 shrink overflow-hidden rounded-xl bg-board p-[2.5px]">
          <Board size={game.size} stones={game.stones} className="w-full" />
        </span>
        <ul className="type-caption flex shrink-0 flex-col gap-3">
          <Detail icon={<Icon name="grid" />}>
            Доска {game.size}×{game.size}
          </Detail>
          <Detail icon={<StoneMark color={game.myColor} />}>Ваши камни</Detail>
          <Detail icon={<Icon name="clock" />}>
            Последний ход
            <span className="mt-0.5 block text-ink-muted">{game.lastMoveAgo}</span>
          </Detail>
        </ul>
      </span>
      <span className="type-caption mt-4 flex items-center justify-center gap-1 border-t border-line-subtle pt-3 text-accent">
        Продолжить игру
        <Icon name="back" className="mx-1 rotate-180" />
      </span>
    </Link>
  )
}

export function HomePage() {
  const [games, setGames] = useState<GameState[]>()
  useEffect(() => {
    void api.getCurrentGames().then(setGames)
  }, [])
  const current = games?.[0]

  return (
    <div className="app-column">
      <title>Главная — Тихий ход</title>
      <main className="flex flex-1 flex-col gap-6 px-4 pt-6 pb-6">
        <header className="flex h-11 items-center gap-2">
          {/* В макете вместо знака приложения пока цветной квадрат. */}
          <span aria-hidden className="size-[35px] rounded-[5px] bg-logo" />
          <h1 className="type-compact flex-1">Главная</h1>
          <Link to="/notifications" aria-label="Уведомления" className="flex size-11 items-center justify-center">
            <Icon name="notification" />
          </Link>
          <Link to="/menu" aria-label="Меню" className="flex size-11 items-center justify-center">
            <Icon name="menu" />
          </Link>
        </header>

        {current && (
          <section className="flex flex-col gap-4">
            <div className="flex h-11 items-center justify-between">
              <h2 className="type-section">Продолжить партию</h2>
              <Link to="/history" className="type-small-strong flex h-11 items-center gap-1 pl-3 text-ink-secondary">
                Все партии
                <Icon name="chevron-right" />
              </Link>
            </div>
            <ContinueCard game={current} />
          </section>
        )}
        {games?.length === 0 && (
          <section className="flex flex-1 flex-col items-center justify-center gap-4">
            {/* Место под иллюстрацию из макета (image 57), файл ещё не выгружен. */}
            <div aria-hidden className="aspect-[343/282] w-full" />
            <p className="type-small tracking-[0.02em] text-ink-secondary">Нет незавершённых партий</p>
          </section>
        )}
      </main>

      <nav
        aria-label="Начать игру"
        className="sticky bottom-0 flex flex-col gap-3 rounded-t-2xl bg-bg px-4 pt-4 pb-6 shadow-bottom"
      >
        <ButtonLink to="/play/bot" icon={<Icon name="bot" />}>
          Играть с ботом
        </ButtonLink>
        <ButtonLink to="/play/friend" icon={<Icon name="friends" />}>
          Играть с другом
        </ButtonLink>
        <Link to="/rules" className="type-caption -my-2.5 flex h-11 items-center self-center px-4 text-action-subtle">
          Правила игры в го
        </Link>
      </nav>
    </div>
  )
}
