import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api'
import { Button, ButtonLink } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { FriendList } from '../components/FriendRow'
import { Icon } from '../components/Icon'
import { Page } from '../components/Page'
import { SearchField } from '../components/SearchField'
import { Loading } from '../components/Spinner'
import { AddFriendSheet } from '../features/AddFriendSheet'
import { ListError } from '../features/ListError'
import { useFriendSearch } from '../features/useFriendSearch'
import { useUser } from '../hooks/useApi'
import { useBack } from '../hooks/useBack'
import { useQuery } from '../hooks/useQuery'

const setupLink = ({ id }: { id: number }) => `/play/friend/setup?to=${id}`

const inviteByLink = (
  <Link to="/play/friend/setup" className="type-action flex h-20 items-center justify-center gap-2 rounded-lg bg-action text-on-action active:bg-action-pressed">
    <Icon name="qrcode" size={48} />
    <span>
      Пригласить по QR
      <br />
      или ссылке
    </span>
  </Link>
)

function Friends() {
  const people = useQuery('friends', api.players.getFriends)
  const [adding, setAdding] = useState(false)
  if (people.failed && !people.data) return <ListError onRetry={people.reload} />
  if (!people.data) return <Loading />

  const { friends } = people.data
  if (friends.length === 0) {
    return (
      <>
        <EmptyState image="no-friends" width={305} height={265} className="gap-5 pt-6" title="Друзей пока нет" text="Добавьте друга, чтобы приглашать его в партии">
          <Button variant="secondary" className="-mt-1 max-w-[271px]" icon={<Icon name="add-friend" />} onClick={() => setAdding(true)}>
            Добавить друга
          </Button>
        </EmptyState>
        {adding && <AddFriendSheet onClose={() => setAdding(false)} />}
      </>
    )
  }
  return (
    <section className="mt-6 flex animate-appear flex-col gap-4">
      <div className="flex h-11 items-center justify-between">
        <h2 className="type-section">Друзья</h2>
        <Link to="/play/friend/all" className="type-small-strong flex h-11 items-center gap-0.5 pl-3 text-ink-secondary">
          Все друзья
          <Icon name="chevron-right" size={24} stroke={2} />
        </Link>
      </div>
      <FriendList friends={friends.slice(0, 5)} linkTo={setupLink} />
    </section>
  )
}

export function PlayFriendPage() {
  const back = useBack()
  const user = useUser()
  return (
    <Page title="Играть с другом" onBack={back} bottom={inviteByLink}>
      {user ? (
        <Friends />
      ) : (
        <EmptyState
          image="guest"
          width={326}
          height={265}
          className="gap-5 pt-6"
          title="Приглашайте друзей из списка"
          text="Войдите или зарегистрируйтесь, чтобы выбирать друзей и приглашать их в партию"
        >
          <div className="-mt-1 w-full max-w-[271px]">
            <ButtonLink to="/login" state={{ from: '/play/friend' }} variant="secondary">
              Войти/Зарегистрироваться
            </ButtonLink>
          </div>
        </EmptyState>
      )}
    </Page>
  )
}

/** Все друзья в сценарии приглашения: нажатие ведёт к настройке партии, а не в профиль. */
export function PickFriendPage() {
  const back = useBack('/play/friend')
  const people = useQuery('friends', api.players.getFriends)
  const { query, setQuery, found } = useFriendSearch(people.data?.friends)
  return (
    <Page title="Все друзья" onBack={back} className="gap-4">
      <div className="pt-2">
        <SearchField value={query} onChange={setQuery} placeholder="Поиск по друзьям" />
      </div>
      {people.failed && !found && <ListError onRetry={people.reload} />}
      {people.loading && !found && <Loading />}
      {found && found.length > 0 && <FriendList friends={found} linkTo={setupLink} />}
      {found?.length === 0 && <NotFound className="pt-29" />}
    </Page>
  )
}

export function NotFound({ className }: { className?: string }) {
  return (
    <EmptyState image="not-found" width={248} height={196} large className={`gap-4 ${className}`} title="Ничего не найдено" text="Попробуйте изменить поисковый запрос" />
  )
}
