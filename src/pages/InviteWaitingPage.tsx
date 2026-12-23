import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { api } from '../api'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { Message } from '../components/EmptyState'
import { Icon } from '../components/Icon'
import { MessageDialog } from '../components/Modal'
import { Page } from '../components/Page'
import { ParamsSummary } from '../components/ParamsSummary'
import { Presence } from '../components/Presence'
import { Snackbar } from '../components/Snackbar'
import { formatSeconds } from '../format'
import { useInvite } from '../hooks/useApi'
import { useCopy } from '../hooks/useCopy'
import { useCountdown } from '../hooks/useCountdown'
import { SystemState } from './SystemState'

const tile = 'type-caption flex h-17.5 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-line-card bg-card active:bg-card-pressed'

/** Экран автора приглашения. */
export function InviteWaitingPage() {
  const { inviteId = '' } = useParams()
  const navigate = useNavigate()
  const invite = useInvite(inviteId)
  const link = `${location.origin}${import.meta.env.BASE_URL}invites/${inviteId}`
  const copied = useCopy(link)
  const [confirming, setConfirming] = useState(false)
  const left = useCountdown(invite?.expiresAt ?? 0)
  const gameId = invite?.status === 'accepted' ? invite.gameId : null

  useEffect(() => {
    if (gameId) navigate(`/games/${gameId}`, { replace: true })
  }, [gameId, navigate])

  if (invite === undefined) return null
  if (invite === null || !invite.isMine) return <SystemState kind="invite-unavailable" />

  const toSetup = () => navigate(`/play/friend/setup${invite.to ? `?to=${invite.to.id}` : ''}`, { replace: true })

  if (invite.status === 'expired') {
    return (
      <Page title="Ожидание соперника" onBack={toSetup}>
        <Message title="Время приглашения истекло" text="Соперник не успел присоединиться">
          <Button variant="secondary" onClick={toSetup}>К настройкам партии</Button>
        </Message>
      </Page>
    )
  }

  async function cancel() {
    await api.invites.cancel(inviteId)
    toSetup()
  }

  async function share() {
    try {
      await navigator.share({ title: 'Партия в го', url: link })
    } catch (error) {
      // Закрытое окно «Поделиться» — не ошибка, приглашение остаётся в силе.
      if (!(error instanceof DOMException && error.name === 'AbortError')) await copied.copy()
    }
  }

  return (
    <Page
      title="Ожидание соперника"
      onBack={() => setConfirming(true)}
      bottom={<Button variant="secondary" onClick={() => setConfirming(true)}>Отменить приглашение</Button>}
    >
      <div className="flex flex-col items-center gap-6 pt-6">
        {invite.to ? (
          <div className="flex flex-col items-center gap-3 pt-1.5 text-center">
            <Avatar size={132} avatar={invite.to.avatar} />
            <div className="flex flex-col gap-1">
              <h2 className="type-compact">{invite.to.name}</h2>
              <p className="type-small text-ink-secondary">Приглашение отправлено</p>
            </div>
          </div>
        ) : (
          <>
            <QRCodeSVG className="qr" value={link} size={204} bgColor="transparent" title="QR-код со ссылкой на партию" />
            <div className="-mb-2 flex w-full animate-appear gap-2">
              <button type="button" onClick={copied.copy} className={`${tile} ${copied.status === 'copied' ? 'bg-action' : ''}`}>
                <Icon name={copied.status === 'copied' ? 'check' : 'copy'} size={24} />
                {copied.status === 'copied' ? 'Ссылка скопирована' : 'Копировать ссылку'}
              </button>
              <button type="button" onClick={share} className={tile}>
                <Icon name="share" size={24} />
                Поделиться ссылкой
              </button>
            </div>
          </>
        )}
        <div className="w-full animate-appear">
          <ParamsSummary invite={invite} />
        </div>
      </div>
      <p role="timer" className="type-small mt-4 mb-4 text-center text-ink-secondary tabular-nums">
        До истечения приглашения&ensp;{formatSeconds(left)}
      </p>
      <Presence show={copied.status === 'failed'} className="mt-auto">
        <Snackbar text="Ссылка не скопирована" onRetry={copied.copy} />
      </Presence>

      {confirming && (
        <MessageDialog
          title="Отменить приглашение?"
          text={invite.to ? 'Соперник больше не сможет присоединиться к партии' : 'QR-код и ссылка станут недоступны'}
          onClose={() => setConfirming(false)}
        >
          <Button onClick={() => setConfirming(false)}>Продолжить ожидание</Button>
          <Button variant="secondary" onClick={cancel}>Отменить приглашение</Button>
        </MessageDialog>
      )}
    </Page>
  )
}
