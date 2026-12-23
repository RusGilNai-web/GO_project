import { useState, type MouseEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import type { User } from '../api/types'
import { useUser } from '../hooks/useApi'
import { useCopy } from '../hooks/useCopy'
import { ThemeToggle } from '../features/theme/ThemeToggle'
import { Avatar } from './Avatar'
import { ButtonLink } from './Button'
import { CopyId } from './CopyId'
import { Icon, type IconName } from './Icon'
import { Modal } from './Modal'
import { Presence } from './Presence'
import { Snackbar } from './Snackbar'

const sections: { to: string; label: string; icon: IconName; size: number }[] = [
  { to: '/', label: 'Главная', icon: 'home', size: 26.7 },
  { to: '/friends', label: 'Друзья', icon: 'friends', size: 26.7 },
  { to: '/history', label: 'Все партии', icon: 'notebook', size: 22.9 },
  { to: '/profile', label: 'Профиль', icon: 'user', size: 26.7 },
  { to: '/settings', label: 'Настройки', icon: 'settings', size: 26.7 },
]

function Account({ user }: { user: User }) {
  const copied = useCopy(String(user.id))
  return (
    <>
      <div className="flex items-center gap-2">
        <Avatar size={80} avatar={user.avatar} />
        <div className="min-w-0">
          <p className="type-compact truncate">{user.name}</p>
          <CopyId id={user.id} copied={copied} />
        </div>
      </div>
      <Presence show={copied.status === 'failed'} className="mt-auto">
        <Snackbar text="Не удалось скопировать ID" onRetry={copied.copy} />
      </Presence>
    </>
  )
}

/** Тема, колокольчик и бургер с боковым меню. */
export function HeaderActions() {
  const [open, setOpen] = useState(false)
  const user = useUser()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  /** Сначала закрываем меню, затем меняем экран, чтобы движения не накладывались. */
  function go(event: MouseEvent, to: string) {
    event.preventDefault()
    setOpen(false)
    if (to !== pathname) setTimeout(() => navigate(to), 160)
  }

  return (
    <>
      <ThemeToggle />
      <Link to="/notifications" aria-label="Уведомления" className="flex size-11 max-[359px]:size-10 items-center justify-center">
        <Icon name="notification" size={26.7} stroke={2} />
      </Link>
      <button type="button" onClick={() => setOpen(true)} aria-label="Меню" className="flex size-11 max-[359px]:size-10 cursor-pointer items-center justify-center">
        <Icon name="menu" size={26.7} stroke={2.5} />
      </button>
      {open && (
        <Modal label="Меню" placement="right" onClose={() => setOpen(false)}>
          <div className="flex min-h-full flex-col justify-between gap-12 px-4 py-8">
            <div className="flex flex-col gap-3">
              {user ? (
                <Account user={user} />
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <Avatar size={80} />
                    <div className="flex flex-col gap-1">
                      <p className="type-compact">Гость</p>
                      <p className="type-small text-ink-secondary">Чтобы сохранять партии и&nbsp;добавлять друзей</p>
                    </div>
                  </div>
                  <ButtonLink to="/login" onClick={(event) => go(event, '/login')}>Войти/Зарегистрироваться</ButtonLink>
                </>
              )}
            </div>
            <nav aria-label="Разделы" className="flex flex-col gap-6">
              {sections.map(({ to, label, icon, size }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={(event) => go(event, to)}
                  className="type-action flex h-15 items-center gap-3 rounded-lg px-4 active:bg-card aria-[current=page]:bg-action aria-[current=page]:text-on-action"
                >
                  <span className="flex size-8 items-center justify-center">
                    <Icon name={icon} size={size} stroke={2} />
                  </span>
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>
        </Modal>
      )}
    </>
  )
}
