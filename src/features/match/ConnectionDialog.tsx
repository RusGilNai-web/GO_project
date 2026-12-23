import { useEffect, useState } from 'react'
import type { Connection } from '../../api/types'
import { Button, ButtonLink } from '../../components/Button'
import { MessageDialog } from '../../components/Modal'

interface Props {
  connection: Connection
  myTurn: boolean
  /** Повторное подключение или закрытие окна, если играть уже можно. */
  onReconnect: () => void
}

export function ConnectionDialog({ connection, myTurn, onReconnect }: Props) {
  const [dismissed, setDismissed] = useState(false)
  useEffect(() => { if (connection !== 'opponent-lost') setDismissed(false) }, [connection])
  const home = <ButtonLink to="/" variant="secondary">На главную</ButtonLink>
  switch (connection) {
    case 'online':
      return null
    case 'lost':
      return (
        <MessageDialog key={connection} title="Нет соединения" text="Время идёт. Проверьте сеть и подключитесь снова">
          <Button onClick={onReconnect}>Подключиться</Button>
          {home}
        </MessageDialog>
      )
    case 'move-unknown':
      return (
        <MessageDialog key={connection} title="Проверка хода" text="Связь прервалась. Проверим, принят ли ваш ход">
          <Button onClick={onReconnect}>Проверить ход</Button>
          {home}
        </MessageDialog>
      )
    case 'syncing':
      return (
        <MessageDialog key={connection} waiting title="Восстанавливаем связь" text="Сверяем позицию и время с сервером">
          <ButtonLink to="/">На главную</ButtonLink>
        </MessageDialog>
      )
    case 'move-rejected':
      return (
        <MessageDialog key={connection} title="Ход не принят" text="Нажмите на точку ещё раз, чтобы сделать ход" onClose={onReconnect}>
          <Button onClick={onReconnect}>К доске</Button>
        </MessageDialog>
      )
    case 'opponent-lost':
      if (dismissed) return null
      return (
        <MessageDialog
          key={connection}
          waiting
          title="Ждём соперника"
          text={myTurn ? 'Соперник потерял связь. Ваше время идёт, можно продолжать игру' : 'Соперник потерял связь. Его время продолжает идти'}
          onClose={() => setDismissed(true)}
        >
          <Button onClick={() => setDismissed(true)}>К доске</Button>
        </MessageDialog>
      )
  }
}
