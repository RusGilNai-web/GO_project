import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api } from '../api'
import { Button } from '../components/Button'
import { Switch } from '../components/Choice'
import { HeaderActions } from '../components/HeaderActions'
import { Icon } from '../components/Icon'
import { MessageDialog } from '../components/Modal'
import { Page } from '../components/Page'
import { useUser } from '../hooks/useApi'
import { useBack } from '../hooks/useBack'
import { usePreferences } from '../preferences'

function BrowserNotifications({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const supported = 'Notification' in window
  const [permission, setPermission] = useState(() => (supported ? Notification.permission : 'denied'))

  if (permission === 'denied') {
    return (
      <div className="flex min-h-15 flex-col justify-center gap-1 pt-2">
        <p className="type-body">Уведомления браузера</p>
        <p className="type-small text-ink-secondary">
          {supported ? 'Уведомления запрещены в настройках браузера' : 'Этот браузер не поддерживает уведомления'}
        </p>
      </div>
    )
  }
  return (
    <Switch
      label="Уведомления браузера"
      checked={checked && permission === 'granted'}
      onChange={async (next) => {
        const answer = next ? await Notification.requestPermission() : permission
        setPermission(answer)
        onChange(next && answer === 'granted')
      }}
    />
  )
}

export function SettingsPage() {
  const back = useBack()
  const navigate = useNavigate()
  const user = useUser()
  const [preferences, change] = usePreferences()
  const [leaving, setLeaving] = useState(false)

  return (
    <Page title="Настройки" onBack={back} right={<HeaderActions />}>
      <div className="flex flex-col gap-6 pt-7 *:not-last:border-b *:not-last:border-line-subtle *:not-last:pb-6">
        <section>
          <h2 className="type-section">Игра</h2>
          <Switch label="Звук" checked={preferences.sound} onChange={(sound) => change({ sound })} />
          <Switch label="Вибрация" checked={preferences.vibration} onChange={(vibration) => change({ vibration })} />
        </section>
        <section>
          <h2 className="type-section">Уведомления</h2>
          <BrowserNotifications checked={preferences.notifications} onChange={(notifications) => change({ notifications })} />
        </section>
        {user && (
          <section>
            <h2 className="type-section">Аккаунт</h2>
            <Link to="/profile/edit" className="type-body flex h-15 items-center gap-3">
              <Icon name="user" />
              <span className="flex-1">Настроить профиль</span>
              <Icon name="chevron-right" />
            </Link>
            <button type="button" onClick={() => setLeaving(true)} className="type-action h-14 cursor-pointer text-accent">
              Выйти из аккаунта
            </button>
          </section>
        )}
      </div>
      {leaving && (
        <MessageDialog title="Выйти из аккаунта?" onClose={() => setLeaving(false)}>
          <Button onClick={() => setLeaving(false)}>Остаться</Button>
          <Button
            variant="secondary"
            onClick={async () => {
              await api.session.logout()
              navigate('/', { replace: true })
            }}
          >
            Выйти
          </Button>
        </MessageDialog>
      )}
    </Page>
  )
}
