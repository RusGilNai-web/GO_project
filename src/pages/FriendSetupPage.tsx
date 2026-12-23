import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api } from '../api'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { Icon } from '../components/Icon'
import { Page } from '../components/Page'
import { ColorField, HandicapField, KomiNote, SizeField, TimeField } from '../features/setup/fields'
import { useGameSettings } from '../features/setup/settings'
import { useBack } from '../hooks/useBack'
import { useQuery } from '../hooks/useQuery'

/** Условия партии: с ?to=ID — личное приглашение, без него — QR и ссылка. */
export function FriendSetupPage() {
  const back = useBack('/play/friend')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const friendId = Number(params.get('to')) || null
  const friend = useQuery(`player-${friendId}`, () => (friendId ? api.players.getProfile(friendId) : Promise.resolve(null)))
  const [settings, change] = useGameSettings('friend')
  const [status, setStatus] = useState<'idle' | 'creating' | 'failed'>('idle')

  async function create() {
    setStatus('creating')
    try {
      const { inviteId } = await api.invites.create(settings, friendId)
      navigate(`/invites/${inviteId}/waiting`, { replace: true })
    } catch {
      setStatus('failed')
    }
  }

  return (
    <Page
      title="Настройки партии"
      onBack={back}
      className="gap-6"
      bottom={
        <>
          {status === 'failed' ? (
            <div role="alert" className="flex flex-col gap-3 text-center">
              <div>
                <p className="type-section">Приглашение не создано</p>
                <p className="type-small text-ink-secondary">Проверьте соединение</p>
              </div>
              <Button variant="secondary" onClick={create}>Повторить</Button>
            </div>
          ) : (
            <Button icon={<Icon name="play" size={25.6} stroke={2} />} loading={status === 'creating' && 'Создаём приглашение…'} onClick={create}>
              {friendId ? 'Отправить приглашение' : 'Создать приглашение'}
            </Button>
          )}
          <KomiNote />
        </>
      }
    >
      {friendId && (
        <div className="flex h-12.5 items-center gap-2">
          <Avatar size={50} avatar={friend.data?.avatar} />
          <div className="min-w-0">
            <p className="type-compact truncate">{friend.data?.name ?? '…'}</p>
            <p className="type-small text-ink-secondary">Соперник</p>
          </div>
        </div>
      )}
      <SizeField settings={settings} onChange={change} />
      <ColorField settings={settings} onChange={change} />
      <TimeField settings={settings} onChange={change} />
      <HandicapField settings={settings} onChange={change} />
    </Page>
  )
}
