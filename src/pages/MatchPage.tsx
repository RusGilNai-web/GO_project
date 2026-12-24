import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../api'
import type { GameState, MoveError, Point } from '../api/types'
import { Button, ButtonLink } from '../components/Button'
import { Icon, type IconName } from '../components/Icon'
import { Message } from '../components/EmptyState'
import { MessageDialog, Sheet } from '../components/Modal'
import { Page } from '../components/Page'
import { formatPoint } from '../features/match/coordinates'
import { PlayableBoard } from '../features/match/PlayableBoard'
import { ConnectionDialog } from '../features/match/ConnectionDialog'
import { PlayerRow } from '../features/match/PlayerRow'
import { useGame } from '../hooks/useApi'
import { getPreferences } from '../preferences'

interface Notice {
  title: string
  text: string
}

const moveErrors: Record<MoveError, Notice> = {
  occupied: { title: 'Точка уже занята', text: 'Выберите другое пересечение' },
  ko: { title: 'Такой ход повторяет позицию', text: 'По правилу ко сначала сыграйте в другом месте' },
  suicide: { title: 'У группы не останется свобод', text: 'Выберите другое пересечение' },
  'not-your-turn': { title: 'Сейчас ход соперника', text: 'Дождитесь своей очереди' },
}

const samePoint = (a: Point | null, b: Point | null) => a?.x === b?.x && a?.y === b?.y

function statusLine(game: GameState, selected: Point | null) {
  if (selected) return 'Для подтверждения нажмите на точку ещё раз'
  if (game.opponentPassed) return 'Соперник спасовал'
  if (game.moveNumber === 1) return 'Выберите точку для первого хода'
  const last = game.lastMove ? `Последний ход ${formatPoint(game.lastMove, game.size)}` : 'Пас'
  return `Ход ${game.moveNumber}  ·  ${last}`
}

function ActionButton(props: { icon: IconName; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={props.disabled}
      onClick={props.onClick}
      className="type-caption flex h-17 flex-1 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl bg-card text-on-action active:bg-card-pressed disabled:cursor-default disabled:text-ink-disabled disabled:active:bg-card"
    >
      <Icon name={props.icon} size={22} className={props.disabled ? '' : 'text-action-subtle'} />
      {props.label}
    </button>
  )
}

export function GameUnavailable() {
  const navigate = useNavigate()
  return (
    <Page title="Партия" onBack={() => navigate('/')}>
      <Message title="Партия недоступна" text="Проверьте список текущих партий">
        <ButtonLink to="/history" variant="secondary">Все партии</ButtonLink>
      </Message>
    </Page>
  )
}

export function MatchPage() {
  const { gameId = '' } = useParams()
  // key сбрасывает выбор точки, приближение и окна при переходе в другую партию.
  return <Match key={gameId} gameId={gameId} />
}

function Match({ gameId }: { gameId: string }) {
  const navigate = useNavigate()
  const game = useGame(gameId)
  const [selected, setSelected] = useState<Point | null>(null)
  const [zoomed, setZoomed] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [overlay, setOverlay] = useState<'menu' | 'resign' | 'scoring' | null>(null)
  const [sending, setSending] = useState(false)
  const [requesting, setRequesting] = useState(false)
  // Подсказка относится к позиции, для которой показана: с новым ходом старая исчезает,
  // а пришедшая вместе с ним остаётся.
  const moveNumber = game?.moveNumber
  const [noticed, setNoticed] = useState({ moveNumber, notice })
  if (noticed.moveNumber !== moveNumber || noticed.notice !== notice) {
    const outdated = noticed.moveNumber !== moveNumber && noticed.notice === notice
    if (outdated) setNotice(null)
    setNoticed({ moveNumber, notice: outdated ? null : notice })
  }

  const phase = game?.phase
  useEffect(() => {
    if (phase === 'scoring') navigate(`/games/${gameId}/scoring`, { replace: true })
    if (phase === 'finished') navigate(`/games/${gameId}/result`, { replace: true })
  }, [phase, gameId, navigate])

  if (game === undefined) return null
  if (game === null) return <GameUnavailable />

  const opponentColor = game.myColor === 'black' ? 'white' : 'black'
  const opponent = game.players[opponentColor]
  const againstBot = opponent.kind === 'bot'
  const myTurn = game.phase === 'active' && game.toMove === game.myColor
  // Пока своей связи нет, партией управлять нельзя.
  const online = game.connection === 'online' || game.connection === 'opponent-lost'
  const blocked = !online || !myTurn || sending || requesting

  function select(point: Point) {
    setNotice(null)
    setSelected(point)
  }

  async function handlePoint(point: Point) {
    if (game!.stones[point.y * game!.size + point.x] !== null) {
      setSelected(null)
      setNotice(moveErrors.occupied)
      return
    }
    if (!samePoint(selected, point)) return select(point)
    setSending(true)
    try {
      const result = await api.games.playMove(gameId, point)
      if (result.ok && getPreferences().vibration) navigator.vibrate?.(20)
      if (!result.ok) setNotice(moveErrors[result.error])
    } catch {
      setNotice({ title: 'Не удалось отправить ход', text: 'Обновляем состояние партии' })
      void api.games.reconnect(gameId)
    } finally {
      setSending(false)
      setSelected(null)
    }
  }

  function pass() {
    setSelected(null)
    setOverlay(null)
    void api.games.pass(gameId).catch(() => setNotice({ title: "Не удалось спасовать", text: "Повторите попытку" }))
  }

  async function handleUndo() {
    setSelected(null)
    setRequesting(true)
    if (!againstBot) {
      setNotice({ title: 'Запрос на отмену отправлен', text: `Ждём ответа. Соперник: ${opponent.name}` })
    }
    const answer = await api.games.requestUndo(gameId).catch(() => 'declined' as const)
    setRequesting(false)
    setNotice(
      answer === 'accepted'
        ? { title: 'Ход отменён', text: 'Вернулись к позиции до последнего хода' }
        : { title: 'Отмена хода отклонена', text: 'Позиция не изменилась' },
    )
  }

  async function handlePause() {
    setOverlay(null)
    setRequesting(true)
    if (!againstBot) setNotice({ title: 'Пауза предложена', text: 'До ответа соперника игра продолжается' })
    const answer = await api.games.requestPause(gameId).catch(() => 'declined' as const)
    setRequesting(false)
    setNotice(answer === 'accepted' ? null : { title: 'Пауза отклонена', text: 'Игра продолжается' })
  }

  return (
    <main className="app-column px-3 pb-6">
      <title>Партия — Гошка</title>
      <header className="mt-4.5 flex h-11 shrink-0 items-center">
        <Link to="/" aria-label="На главную" className="-ml-2 flex h-11 w-9.5 items-center justify-center text-accent">
          <Icon name="back" size={20} />
        </Link>
        <h1 className="type-compact">Партия</h1>
        {game.size > 9 && (
          <button
            type="button"
            onClick={() => setZoomed(!zoomed)}
            className="type-small-strong ml-auto h-11 cursor-pointer px-1 text-accent"
          >
            {zoomed ? 'Вся доска' : 'Приблизить'}
          </button>
        )}
      </header>

      <div className="mx-auto mt-[clamp(0px,calc((100dvh-690px)*0.4),40px)] flex w-full max-w-[max(280px,calc(100dvh-330px))] flex-col gap-5">
        <PlayerRow game={game} color={opponentColor} />
        <PlayableBoard
          game={game}
          selected={selected}
          previewColor={game.myColor}
          zoomed={zoomed}
          disabled={blocked}
          onPoint={handlePoint}
          onSelect={select}
        />
        <PlayerRow game={game} color={game.myColor} />
      </div>

      <div role="status" className="type-small flex min-h-11 flex-1 pt-[clamp(0px,calc((100dvh-690px)*0.12),14px)] flex-col items-center justify-center text-center text-ink-secondary">
        {/* Сообщения заменяют друг друга в одной строке. */}
        <div key={notice ? notice.title : selected ? 'hint' : 'move'} className="animate-appear [animation-duration:140ms]">
          {notice ? (
            <>
              <p className="type-section text-ink">{notice.title}</p>
              <p>{notice.text}</p>
            </>
          ) : (
            <p className="whitespace-pre-wrap">{statusLine(game, selected)}</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 gap-2">
        <ActionButton icon="undo" label="Отменить ход" disabled={!online || !game.canUndo || requesting} onClick={handleUndo} />
        <ActionButton
          icon="pass"
          label="Пас"
          disabled={blocked}
          onClick={() => (game.opponentPassed ? setOverlay('scoring') : pass())}
        />
        <ActionButton icon="more" label="Ещё" disabled={!online} onClick={() => setOverlay('menu')} />
      </div>

      {overlay === 'menu' && (
        <Sheet label="Действия партии" onClose={() => setOverlay(null)}>
          <div className="type-action flex flex-col">
            <button
              type="button"
              disabled={requesting}
              onClick={handlePause}
              className="h-13 cursor-pointer border-b border-line-subtle text-left disabled:text-ink-disabled"
            >
              {againstBot ? 'Пауза' : 'Предложить паузу'}
            </button>
            <button type="button" onClick={() => setOverlay('resign')} className="h-13 cursor-pointer text-left text-negative">
              Сдаться
            </button>
          </div>
        </Sheet>
      )}

      {overlay === 'resign' && (
        <MessageDialog title="Сдаться в этой партии?" text="Соперник победит" onClose={() => setOverlay(null)}>
          <Button onClick={() => setOverlay(null)}>Продолжить игру</Button>
          <Button variant="secondary" onClick={() => void api.games.resign(gameId)}>
            Сдаться
          </Button>
        </MessageDialog>
      )}

      {overlay === 'scoring' && (
        <MessageDialog title="Перейти к подсчёту?" text="После двух пасов подряд начнётся подсчёт очков" onClose={() => setOverlay(null)}>
          <Button onClick={pass}>Пас и подсчёт</Button>
          <Button variant="secondary" onClick={() => setOverlay(null)}>Продолжить игру</Button>
        </MessageDialog>
      )}

      {game.incoming && (
        <MessageDialog
          title={game.incoming === 'undo' ? 'Отменить ход?' : 'Поставить на паузу?'}
          text={`${opponent.name} ${game.incoming === 'undo' ? 'просит отменить последний ход' : 'предлагает приостановить партию'}`}
        >
          <Button onClick={() => api.games.answerRequest(gameId, true)}>
            {game.incoming === 'undo' ? 'Разрешить' : 'Принять'}
          </Button>
          <Button variant="secondary" onClick={() => api.games.answerRequest(gameId, false)}>Отклонить</Button>
        </MessageDialog>
      )}

      <ConnectionDialog connection={game.connection} myTurn={game.toMove === game.myColor} onReconnect={() => api.games.reconnect(gameId)} />

      {game.phase === 'paused' && (
        <MessageDialog title="Игра на паузе">
          <Button onClick={() => void api.games.resume(gameId)}>Продолжить игру</Button>
        </MessageDialog>
      )}
    </main>
  )
}
