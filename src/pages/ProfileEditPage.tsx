import { useId, useState } from 'react'
import { Navigate, useBlocker } from 'react-router'
import { api } from '../api'
import type { User } from '../api/types'
import { Avatar, avatars } from '../components/Avatar'
import { Button } from '../components/Button'
import { MessageDialog } from '../components/Modal'
import { Page } from '../components/Page'
import { TextField } from '../components/TextField'
import { checkNickname } from '../features/nickname'
import { useUser } from '../hooks/useApi'
import { useBack } from '../hooks/useBack'

function ProfileForm({ user }: { user: User }) {
  const back = useBack('/profile')
  const group = useId()
  const [avatar, setAvatar] = useState(user.avatar)
  const [name, setName] = useState(user.name)
  const [touched, setTouched] = useState(false)
  const [status, setStatus] = useState<'idle' | 'saving' | 'name-taken' | 'failed'>('idle')

  const problem = checkNickname(name)
  const changed = avatar !== user.avatar || name.trim() !== user.name
  // После сохранения `user` обновляется, изменений больше нет и выход свободен.
  const blocker = useBlocker(changed)

  async function save() {
    setStatus('saving')
    try {
      const result = await api.session.updateProfile({ name: name.trim(), avatar })
      if (!result.ok) return setStatus(result.error)
      back()
    } catch {
      setStatus('failed')
    }
  }

  return (
    <Page
      title="Настроить профиль"
      onBack={back}
      bottom={
        status === 'failed' ? (
          <>
            <div role="alert" className="flex animate-rise flex-col gap-1 text-center">
              <p className="type-section">Изменения не сохранены</p>
              <p className="type-small text-ink-secondary">Проверьте соединение</p>
            </div>
            <Button variant="secondary" onClick={save}>Повторить</Button>
          </>
        ) : (
          <Button disabled={!changed || Boolean(problem) || status === 'name-taken'} loading={status === 'saving' && 'Сохраняем…'} onClick={save}>
            Сохранить
          </Button>
        )
      }
    >
      <div className="flex flex-col items-center gap-4 pt-8">
        <span key={avatar} className="animate-appear rounded-full">
          <Avatar size={126} avatar={avatar} />
        </span>
        <div role="radiogroup" aria-label="Аватар" className="grid grid-cols-5 gap-x-2 gap-y-4">
          {avatars.map(({ id, label }) => (
            <label key={id} className="flex size-15 cursor-pointer items-center justify-center rounded-full border-2 border-transparent has-checked:border-accent has-focus-visible:outline-2 has-focus-visible:outline-action-subtle">
              <input type="radio" name={group} aria-label={label} checked={avatar === id} onChange={() => setAvatar(id)} className="sr-only" />
              <Avatar size={50} avatar={id} />
            </label>
          ))}
        </div>
      </div>
      <TextField
        label="Никнейм"
        className="mt-8"
        autoComplete="nickname"
        value={name}
        disabled={status === 'saving'}
        onBlur={() => setTouched(true)}
        onChange={(event) => {
          setName(event.target.value)
          setStatus('idle')
        }}
        error={status === 'name-taken' ? 'Этот никнейм уже занят. Выберите другой' : touched && problem ? problem : false}
      />
      {blocker.state === 'blocked' && (
        <MessageDialog title="Выйти без сохранения?" text="Изменения профиля будут потеряны" onClose={blocker.reset}>
          <Button onClick={blocker.reset}>Продолжить настройку</Button>
          <Button variant="secondary" onClick={blocker.proceed}>Выйти без сохранения</Button>
        </MessageDialog>
      )}
    </Page>
  )
}

export function ProfileEditPage() {
  const user = useUser()
  if (!user) return <Navigate to="/login" replace state={{ from: '/profile/edit' }} />
  return <ProfileForm user={user} />
}
