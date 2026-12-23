import type { ReactNode } from 'react'
import { Navigate, useParams } from 'react-router'
import { api } from '../api'
import type { PlayerProfile } from '../api/types'
import { Avatar } from '../components/Avatar'
import { Button, ButtonLink } from '../components/Button'
import { CopyId } from '../components/CopyId'
import { Message } from '../components/EmptyState'
import { HeaderActions } from '../components/HeaderActions'
import { Icon } from '../components/Icon'
import { Page } from '../components/Page'
import { Presence } from '../components/Presence'
import { Snackbar } from '../components/Snackbar'
import { Loading } from '../components/Spinner'
import { useUser } from '../hooks/useApi'
import { useBack } from '../hooks/useBack'
import { useCopy } from '../hooks/useCopy'
import { useQuery } from '../hooks/useQuery'

interface ProfileViewProps {
  title: string
  userId: number
  right?: ReactNode
  bottom: (profile: PlayerProfile) => ReactNode
}

function ProfileView({ title, userId, right, bottom }: ProfileViewProps) {
  const back = useBack()
  const profile = useQuery(`player-${userId}`, () => api.players.getProfile(userId))
  const copied = useCopy(String(userId))
  const { data } = profile

  if (!data) {
    return (
      <Page title={title} onBack={back} right={right}>
        {profile.loading ? (
          <Loading />
        ) : profile.failed ? (
          <Message title="Не удалось загрузить профиль" text="Проверьте соединение">
            <Button variant="secondary" onClick={profile.reload}>Повторить</Button>
          </Message>
        ) : (
          <Message title="Профиль недоступен" text="Обновите список друзей">
            <ButtonLink to="/friends" variant="secondary">К списку друзей</ButtonLink>
          </Message>
        )}
      </Page>
    )
  }

  const total = data.wins + data.losses
  const stats = [
    ['Всего партий', total],
    // До первой партии винрейта нет, 0% был бы неправдой.
    ['Винрейт', total ? `${Math.round((data.wins / total) * 100)}%` : '—'],
    ['Побед', data.wins],
    ['Поражений', data.losses],
  ]
  return (
    <Page title={title} onBack={back} right={right} bottom={bottom(data)}>
      <div className="flex flex-col items-center pt-12.5">
        <Avatar size={150} avatar={data.avatar} />
        <h2 className="type-page mt-4 w-full text-center wrap-break-word">{data.name}</h2>
        <CopyId id={data.id} copied={copied} />
      </div>
      <dl className="mt-3 mb-4 grid grid-cols-2 gap-2">
        {stats.map(([label, value]) => (
          <div key={label} className="flex h-20 flex-col-reverse items-center justify-center gap-1 rounded-lg border border-line bg-card text-ink-secondary">
            <dt className="type-small">{label}</dt>
            <dd className="type-compact">{value}</dd>
          </div>
        ))}
      </dl>
      <Presence show={copied.status === 'failed'} className="mt-auto">
        <Snackbar text="Не удалось скопировать ID" onRetry={copied.copy} />
      </Presence>
    </Page>
  )
}

export function ProfilePage() {
  const user = useUser()
  if (!user) return <Navigate to="/login" replace state={{ from: '/profile' }} />
  return <ProfileView title="Мой профиль" userId={user.id} right={<HeaderActions />} bottom={() => <ButtonLink to="/profile/edit">Настроить профиль</ButtonLink>} />
}

export function PlayerPage() {
  const { playerId } = useParams()
  return (
    <ProfileView
      title="Профиль игрока"
      userId={Number(playerId)}
      bottom={({ id, isFriend }) =>
        isFriend ? (
          <ButtonLink to={`/play/friend/setup?to=${id}`} icon={<Icon name="play" size={25.6} stroke={2} />}>
            Пригласить сыграть
          </ButtonLink>
        ) : (
          <>
            <p className="type-small text-center text-ink-secondary">Игрока нет в списке друзей</p>
            <ButtonLink to="/friends">К списку друзей</ButtonLink>
          </>
        )
      }
    />
  )
}
