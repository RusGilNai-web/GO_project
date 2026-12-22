import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { User } from '../api/types'
import { Avatar } from './Avatar'
import { Icon } from './Icon'

const row = 'flex h-21 items-center gap-3 rounded-lg p-3'

function Person({ user }: { user: User }) {
  return (
    <>
      <Avatar size={60} avatar={user.avatar} />
      <span className="type-action min-w-0 flex-1 truncate">{user.name}</span>
    </>
  )
}

export function FriendList({ friends, linkTo }: { friends: User[]; linkTo: (user: User) => string }) {
  return (
    <ul className="flex flex-col gap-4">
      {friends.map((user) => (
        <li key={user.id}>
          <Link to={linkTo(user)} className={`${row} hover:bg-card active:bg-card`}>
            <Person user={user} />
            <Icon name="chevron-right" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function RequestRow({ user, children }: { user: User; children: ReactNode }) {
  return (
    <div className={row}>
      <Person user={user} />
      {children}
    </div>
  )
}

/** Отклонить или принять запрос. Пока ответ отправляется, обе кнопки заблокированы. */
export function AnswerButtons({ name, disabled, onAnswer }: { name: string; disabled: boolean; onAnswer: (accept: boolean) => void }) {
  const button = 'flex size-10 cursor-pointer items-center justify-center rounded-lg disabled:cursor-default disabled:opacity-50'
  return (
    <div className="flex shrink-0 gap-3">
      <button type="button" disabled={disabled} onClick={() => onAnswer(false)} aria-label={`Отклонить запрос: ${name}`} className={`${button} border border-action-subtle text-ink-secondary`}>
        <Icon name="x" size={13.3} stroke={2} />
      </button>
      <button type="button" disabled={disabled} onClick={() => onAnswer(true)} aria-label={`Принять запрос: ${name}`} className={`${button} bg-action-pressed text-accent`}>
        <Icon name="check" size={21.3} stroke={2} />
      </button>
    </div>
  )
}
