import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../api'
import { Button } from '../components/Button'
import { EmptyState, Message } from '../components/EmptyState'
import { GameCard } from '../components/GameCard'
import { HeaderActions } from '../components/HeaderActions'
import { Header } from '../components/Page'
import { Loading } from '../components/Spinner'
import { useBack } from '../hooks/useBack'
import { useQuery } from '../hooks/useQuery'

const tabs = [
  { id: 'current', label: 'Текущие', empty: 'Нет текущих партий' },
  { id: 'finished', label: 'Завершённые', empty: 'Нет завершённых партий' },
] as const

export function GamesPage() {
  const back = useBack()
  const games = useQuery('games', api.games.getAll)
  // Вкладка в адресе: после просмотра записи возвращаемся на неё же.
  const [params, setParams] = useSearchParams()
  const tab = tabs.find(({ id }) => id === params.get('tab')) ?? tabs[0]
  const [firstTab] = useState(tab.id)
  const list = games.data?.[tab.id]

  return (
    <div className="app-column">
      <title>Все партии — Гошка</title>
      <div className="sticky top-0 z-10 flex flex-col gap-6 rounded-b-2xl bg-bg px-4 pt-6 pb-4 shadow-header">
        <Header title="Все партии" onBack={back} right={<HeaderActions />} />
        <div className="type-action relative flex h-12.5 rounded-full border border-action">
          <span aria-hidden className={`absolute inset-y-0 left-0 w-1/2 rounded-full bg-action transition-transform duration-180 ease-in-out ${tab.id === 'finished' ? 'translate-x-full' : ''}`} />
          {tabs.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === tab.id}
              onClick={() =>
                setParams((prev) => {
                  prev.set('tab', id)
                  return prev
                }, { replace: true })
              }
              className="relative flex-1 cursor-pointer rounded-full text-ink-secondary aria-pressed:text-on-action"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <main className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-6">
        {games.loading && !list && <Loading />}
        {games.failed && !list && (
          <Message title="Не удалось загрузить партии" text="Проверьте соединение">
            <Button variant="secondary" onClick={games.reload}>
              Повторить
            </Button>
          </Message>
        )}
        {list && (
          <div key={tab.id} className={`flex flex-col gap-4 ${games.cached && tab.id === firstTab ? '' : 'animate-appear [animation-duration:140ms]'}`}>
            {list.map((game) => <GameCard key={game.id} game={game} />)}
          </div>
        )}
        {list?.length === 0 && (
          <EmptyState image="home" width={343} height={282} className="gap-4 pt-3" text={tab.empty} />
        )}
      </main>
    </div>
  )
}
