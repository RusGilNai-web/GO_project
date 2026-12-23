import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { api } from '../api'
import { Avatar } from '../components/Avatar'
import { Button, TextLink } from '../components/Button'
import { art } from '../components/EmptyState'
import { BottomPanel } from '../components/Page'
import { ParamsSummary } from '../components/ParamsSummary'
import { formatSeconds } from '../format'
import { useInvite, useUser } from '../hooks/useApi'
import { useCountdown } from '../hooks/useCountdown'
import { SystemState } from './SystemState'

/** Экран получателя. Гость присоединяется без входа. */
export function InvitePage() {
  const { inviteId = '' } = useParams()
  const navigate = useNavigate()
  const user = useUser()
  const invite = useInvite(inviteId)
  const left = useCountdown(invite?.expiresAt ?? 0)
  const [status, setStatus] = useState<'idle' | 'joining' | 'taken' | 'unavailable' | 'failed'>('idle')
  const gameId = invite?.status === 'accepted' ? invite.gameId : null

  // Участник начавшейся партии по той же ссылке возвращается на доску.
  useEffect(() => {
    if (gameId) navigate(`/games/${gameId}`, { replace: true })
  }, [gameId, navigate])

  async function join() {
    setStatus('joining')
    try {
      const result = await api.invites.join(inviteId)
      if (!result.ok) setStatus(result.error)
    } catch {
      setStatus('failed')
    }
  }

  if (invite === undefined || gameId) return null
  if (status === 'failed') return <SystemState kind="offline" onRetry={join} />
  if (invite?.status === 'taken' || status === 'taken') return <SystemState kind="invite-taken" />
  if (invite?.status !== 'pending' || status === 'unavailable') return <SystemState kind="invite-unavailable" />
  if (invite.isMine) return <SystemState kind="invite-own" />

  return (
    <div className="app-column">
      <title>Приглашение в партию — Гошка</title>
      <main className={`flex flex-1 flex-col ${invite.from ? 'pt-8' : 'pt-14'}`}>
        <img src={art('invite')} alt="" width={374} height={261} className="w-full animate-appear [animation-duration:260ms]" />
        <div className="flex animate-appear flex-col items-center gap-4 px-4 pt-8 [animation-duration:200ms]">
          <h1 className="type-page">Приглашение в партию</h1>
          {invite.from && (
            <p className="type-small-strong flex items-center gap-2 text-ink-secondary">
              <Avatar size={32} avatar={invite.from.avatar} />
              Приглашает {invite.from.name}
            </p>
          )}
          <ParamsSummary invite={invite} />
          <p role="timer" className="type-small text-ink-secondary tabular-nums">
            До истечения приглашения&ensp;{formatSeconds(left)}
          </p>
          {!user && (
            <TextLink to="/login" state={{ from: `/invites/${inviteId}` }} className="-mt-2 mb-3">
              Войти в аккаунт
            </TextLink>
          )}
        </div>
      </main>
      <BottomPanel className="gap-1 pb-3">
        <Button loading={status === 'joining' && 'Подключаемся…'} onClick={join}>
          Присоединиться к партии
        </Button>
        <TextLink to="/">На главную</TextLink>
      </BottomPanel>
    </div>
  )
}
