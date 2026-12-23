import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api'
import type { Notification } from '../api/types'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { AnswerButtons } from '../components/FriendRow'
import { Icon } from '../components/Icon'
import { Page } from '../components/Page'
import { Loading } from '../components/Spinner'
import { useBack } from '../hooks/useBack'
import { forgetQueries, useQuery } from '../hooks/useQuery'

function Event({ item, onDone }: { item: Notification; onDone: () => Promise<void> }) {
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function answer(accept: boolean) {
    setPending(true)
    setFailed(false)
    try {
      await api.players.answerRequest(item.userId!, accept)
      forgetQueries()
      await onDone()
    } catch {
      setFailed(true)
    }
    setPending(false)
  }

  const content = (
    <>
      {item.avatar ? (
        <Avatar size={44} avatar={item.avatar} />
      ) : (
        <span className="flex size-11 shrink-0 items-center justify-center">
          <Icon name={item.kind === 'move' ? 'grid' : 'notebook'} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={`flex min-h-6 items-center ${item.unread ? 'type-small-strong' : 'type-small'}`}>{item.title}</span>
        <span className={`type-caption ${failed ? 'text-negative' : 'text-ink-secondary'}`}>
          {failed ? 'Не удалось ответить. Попробуйте ещё раз' : item.time}
        </span>
      </span>
    </>
  )
  const row = 'flex min-h-18 items-center gap-3 py-3.5'
  if (item.link) {
    return (
      <Link to={item.link} className={row} onClick={() => {
        void api.notifications.markRead?.(item.id).then(() => forgetQueries()).catch(() => {})
      }}>
        {content}
        <Icon name="chevron-right" size={20} />
      </Link>
    )
  }
  return (
    <div className={row}>
      {content}
      {item.userId && <AnswerButtons name={item.title} disabled={pending} onAnswer={answer} />}
    </div>
  )
}

export function NotificationsPage() {
  const back = useBack()
  const { data, failed, loading, cached, reload } = useQuery('notifications', api.notifications.getAll)
  const groups = [
    { title: 'Новые', items: data?.filter((item) => item.unread) ?? [] },
    { title: 'Ранее', items: data?.filter((item) => !item.unread) ?? [] },
  ].filter(({ items }) => items.length > 0)
  const broken = failed && !data

  return (
    <Page title="Уведомления" onBack={back} bottom={broken && <Button onClick={reload}>Попробовать снова</Button>}>
      {loading && !data && <Loading />}
      {broken && (
        <EmptyState image="mail-failed" width={302} height={279} className="gap-4 pt-16" title="Не удалось загрузить уведомления" text="Проверьте соединение и попробуйте снова" />
      )}
      {data?.length === 0 && <EmptyState image="quiet-bell" width={302} height={279} className="gap-4 pt-16" title="Пока нет уведомлений" />}
      <div className="flex flex-col gap-6 pt-3">
        {groups.map(({ title, items }, i) => (
          <section key={title} className={`flex flex-col gap-1 ${cached ? '' : 'animate-rise'}`} style={{ animationDelay: `${i * 60}ms` }}>
            <h2 className="type-section">{title}</h2>
            <ul className="flex flex-col gap-1">
              {items.map((item) => (
                <li key={item.id}>
                  <Event item={item} onDone={reload} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Page>
  )
}
