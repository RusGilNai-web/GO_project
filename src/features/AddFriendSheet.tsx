import { useState, type FormEvent } from 'react'
import { api } from '../api'
import type { FriendRequestError } from '../api/types'
import { Button } from '../components/Button'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Modal'
import { TextField } from '../components/TextField'

type Problem = FriendRequestError | 'format' | 'network'

/** `error` подсвечивает поле, `canRetry` оставляет кнопку доступной. */
const problems: Record<Problem, { text: string; error?: boolean; canRetry?: boolean }> = {
  format: { text: 'Некорректный ID игрока', error: true },
  'not-found': { text: 'Игрок с таким ID не найден', error: true },
  self: { text: 'Вы не можете добавить себя в друзья', error: true },
  'already-friend': { text: 'Этот игрок уже у вас в друзьях' },
  'already-sent': { text: 'Запрос этому игроку уже отправлен' },
  incoming: { text: 'Этот игрок уже отправил вам запрос' },
  network: { text: 'Не удалось отправить запрос. Попробуйте снова', canRetry: true },
  server: { text: 'Не удалось отправить запрос. Попробуйте позже', canRetry: true },
}

interface Props {
  onClose: () => void
  /** Закрывает шторку и раскрывает входящие запросы. */
  onShowRequests?: () => void
}

export function AddFriendSheet({ onClose, onShowRequests }: Props) {
  const [id, setId] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | Problem>('idle')
  const problem = status in problems ? problems[status as Problem] : null

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!/^\d{5}$/.test(id)) return setStatus('format')
    setStatus('sending')
    try {
      const result = await api.players.sendRequest(Number(id))
      setStatus(result.ok ? 'sent' : result.error)
    } catch {
      setStatus('network')
    }
  }

  return (
    <Sheet label="Добавить друга" onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <h2 className="type-section">Добавить друга</h2>
        <TextField
          label="ID игрока"
          placeholder="Например, 20481"
          inputMode="numeric"
          autoComplete="off"
          value={id}
          readOnly={status === 'sending' || status === 'sent'}
          onChange={(event) => {
            setId(event.target.value.trim())
            setStatus('idle')
          }}
          hint={problem?.text ?? 'ID игрока можно найти в профиле'}
          error={problem?.error && problem.text}
        />
        {status === 'incoming' && onShowRequests ? (
          <Button variant="secondary" className="mt-2" onClick={onShowRequests}>
            К входящим запросам
          </Button>
        ) : status === 'sent' ? (
          <Button className="mt-2" icon={<Icon name="check" size={21.3} stroke={2} />} onClick={onClose}>
            Запрос отправлен
          </Button>
        ) : (
          <Button type="submit" className="mt-2" disabled={!id || Boolean(problem && !problem.canRetry)} loading={status === 'sending' && 'Отправляем запрос'}>
            Отправить запрос
          </Button>
        )}
      </form>
    </Sheet>
  )
}
