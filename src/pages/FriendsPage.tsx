import { useState } from 'react'
import { api } from '../api'
import type { User } from '../api/types'
import { Button, ButtonLink } from '../components/Button'
import { Collapse } from '../components/Collapse'
import { EmptyState } from '../components/EmptyState'
import { AnswerButtons, FriendList, RequestRow } from '../components/FriendRow'
import { HeaderActions } from '../components/HeaderActions'
import { Icon } from '../components/Icon'
import { Page } from '../components/Page'
import { SearchField } from '../components/SearchField'
import { Loading } from '../components/Spinner'
import { AddFriendSheet } from '../features/AddFriendSheet'
import { ListError } from '../features/ListError'
import { useFriendSearch } from '../features/useFriendSearch'
import { useUser } from '../hooks/useApi'
import { useBack } from '../hooks/useBack'
import { forgetQueries, useQuery } from '../hooks/useQuery'
import { NotFound } from './PlayFriendPage'

function Request({ user, onDone }: { user: User; onDone: () => Promise<void> }) {
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState<boolean | null>(null)

  async function answer(accept: boolean) {
    setPending(true)
    setFailed(null)
    try {
      await api.players.answerRequest(user.id, accept)
      forgetQueries()
      await onDone()
    } catch {
      setFailed(accept)
    }
    setPending(false)
  }

  return (
    <li className="flex flex-col gap-3">
      <RequestRow user={user}>
        <AnswerButtons name={user.name} disabled={pending} onAnswer={answer} />
      </RequestRow>
      {failed !== null && (
        <>
          <p role="alert" className="type-caption flex items-center gap-1 rounded-lg border border-line-card bg-card px-3 py-2 text-negative">
            <Icon name="exclamation-circle" size={18.7} className="-mx-px" />
            {failed ? 'Не удалось принять запрос' : 'Не удалось отклонить запрос'}
          </p>
          <Button variant="secondary" onClick={() => answer(failed)}>Повторить</Button>
        </>
      )}
    </li>
  )
}

function Friends() {
  const back = useBack()
  const people = useQuery('friends', api.players.getFriends)
  const { query, setQuery, found } = useFriendSearch(people.data?.friends)
  const [requestsOpen, setRequestsOpen] = useState(false)
  const [adding, setAdding] = useState(false)

  const { friends = [], requests = [] } = people.data ?? {}
  const empty = people.data && friends.length === 0 && requests.length === 0
  const addSheet = adding && (
    <AddFriendSheet
      onClose={() => setAdding(false)}
      onShowRequests={() => {
        setAdding(false)
        setRequestsOpen(true)
      }}
    />
  )

  if (empty) {
    return (
      <Page title="Все друзья" onBack={back} right={<HeaderActions />}>
        <EmptyState image="no-friends" width={305} height={265} className="gap-5 pt-6" title="Друзей пока нет" text="Добавьте друга, чтобы приглашать его в партии">
          <Button variant="secondary" className="-mt-1 max-w-[271px]" icon={<Icon name="add-friend" />} onClick={() => setAdding(true)}>
            Добавить друга
          </Button>
        </EmptyState>
        {addSheet}
      </Page>
    )
  }

  return (
    <Page
      title="Все друзья"
      onBack={back}
      right={<HeaderActions />}
      className="gap-8"
      bottom={
        <Button icon={<Icon name="add-friend" />} onClick={() => setAdding(true)}>
          Добавить друга
        </Button>
      }
    >
      <div className="-mt-2">
        <SearchField value={query} onChange={setQuery} placeholder="Никнейм или ID" />
      </div>
      {people.failed && !people.data && <ListError onRetry={people.reload} />}
      {people.loading && !people.data && <Loading />}
      {requests.length > 0 && (
        <section className="flex flex-col">
          <h2>
            <button type="button" aria-expanded={requestsOpen} onClick={() => setRequestsOpen(!requestsOpen)} className="type-compact -my-2 flex h-11 w-full cursor-pointer items-center justify-between">
              Запросы в друзья ({requests.length})
              <Icon name="chevron-right" size={24} stroke={2} className={`transition-transform duration-200 ease-in-out ${requestsOpen ? '-rotate-90' : 'rotate-90'}`} />
            </button>
          </h2>
          <Collapse open={requestsOpen}>
            <ul className="flex flex-col gap-4 pt-4">
              {requests.map((user) => <Request key={user.id} user={user} onDone={people.reload} />)}
            </ul>
          </Collapse>
        </section>
      )}
      {found && (
        <section className="flex flex-col gap-4">
          <h2 className="type-compact">Список друзей{found.length > 0 && ` (${found.length})`}</h2>
          {found.length > 0 ? (
            <FriendList friends={found} linkTo={({ id }) => `/players/${id}`} />
          ) : query ? (
            <NotFound />
          ) : (
            <EmptyState image="no-friends" width={210} height={183} className="gap-2" title="Друзей пока нет" text="Примите запрос или добавьте друга" />
          )}
        </section>
      )}
      {addSheet}
    </Page>
  )
}

export function FriendsPage() {
  const back = useBack()
  const user = useUser()
  if (user) return <Friends />
  return (
    <Page title="Все друзья" onBack={back} right={<HeaderActions />}>
      <EmptyState
        image="guest"
        width={326}
        height={265}
        className="gap-5 pt-6"
        title="Добавляйте друзей и играйте вместе"
        text="Войдите или зарегистрируйтесь, чтобы добавлять друзей и приглашать их в партии"
      >
        <div className="w-full max-w-[271px]">
          <ButtonLink to="/login" state={{ from: '/friends' }} variant="secondary">
            Войти/Зарегистрироваться
          </ButtonLink>
        </div>
      </EmptyState>
    </Page>
  )
}
