import { Link } from 'react-router'
import { api } from '../api'
import { Avatar } from '../components/Avatar'
import { Button, ButtonLink } from '../components/Button'
import { EmptyState, Message } from '../components/EmptyState'
import { GameCard } from '../components/GameCard'
import { HeaderActions } from '../components/HeaderActions'
import { Icon } from '../components/Icon'
import { BottomPanel } from '../components/Page'
import { Loading } from '../components/Spinner'
import { useQuery } from '../hooks/useQuery'

export function HomePage() {
  const games = useQuery('games', api.games.getAll)
  const invite = useQuery('incoming-invite', api.invites.getIncoming)
  const current = games.data?.current[0]

  return (
    <div className="app-column">
      <title>Гошка</title>
      <main className="relative flex flex-1 flex-col gap-6 px-4 pt-6 pb-6">
        <header className="flex h-11 items-center gap-2">
          {/* В макете вместо знака приложения пока цветной квадрат. */}
          <span aria-hidden className="size-[35px] rounded-[5px] bg-logo" />
          <h1 className="type-compact flex-1">Главная</h1>
          <HeaderActions />
        </header>

        {invite.data && (
          <section aria-label="Приглашение" className="absolute inset-x-4 top-6 animate-drop z-10 flex flex-col gap-4 rounded-lg bg-card px-6 py-3 shadow-header">
            <div className="flex items-center gap-2">
              <Avatar size={42} avatar={invite.data.from?.avatar} />
              <div>
                <h2 className="type-action">Приглашение в партию</h2>
                <p className="type-caption text-ink-secondary">Приглашает {invite.data.from?.name ?? 'гость'}</p>
              </div>
            </div>
            <Link to={`/invites/${invite.data.id}`} className="type-small-strong flex h-10 items-center justify-center rounded-lg bg-action text-on-action">
              Подробнее
            </Link>
          </section>
        )}

        {games.loading && !games.data && <Loading />}
        {games.failed && (
          <Message title="Не удалось загрузить партии" text="Проверьте соединение">
            <Button variant="secondary" onClick={games.reload}>
              Повторить
            </Button>
          </Message>
        )}
        {current && (
          <section className={`flex flex-col gap-4 ${games.cached ? '' : 'animate-appear [animation-duration:180ms]'}`}>
            <div className="flex h-11 items-center justify-between">
              <h2 className="type-section">Продолжить партию</h2>
              <Link to="/history" className="type-small-strong flex h-11 items-center gap-0.5 pl-3 text-ink-secondary">
                Все партии
                <Icon name="chevron-right" size={24} stroke={2} />
              </Link>
            </div>
            <GameCard game={current} action="Продолжить игру" />
          </section>
        )}
        {games.data && !current && (
          <div className="flex flex-1 flex-col justify-center">
            <EmptyState image="home" width={343} height={282} className="gap-4" text="Нет незавершённых партий" />
          </div>
        )}
      </main>

      <BottomPanel>
        <ButtonLink to="/play/bot" icon={<Icon name="bot" className="text-ink" />}>
          Играть с ботом
        </ButtonLink>
        <ButtonLink to="/play/friend" icon={<Icon name="friends" className="text-ink" />}>
          Играть с другом
        </ButtonLink>
        <Link to="/rules" className="type-caption -my-2.5 flex h-11 items-center self-center px-4 text-action-subtle">
          Правила игры в го
        </Link>
      </BottomPanel>
    </div>
  )
}
