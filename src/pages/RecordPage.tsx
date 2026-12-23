import { useState } from 'react'
import { useParams } from 'react-router'
import { api } from '../api'
import type { GameState, RecordFrame } from '../api/types'
import { Button, ButtonLink } from '../components/Button'
import { Message } from '../components/EmptyState'
import { Page } from '../components/Page'
import { Loading } from '../components/Spinner'
import { Board } from '../features/match/Board'
import { PlayerRow } from '../features/match/PlayerRow'
import { formatPoints, formatTime } from '../format'
import { useBack } from '../hooks/useBack'
import { useQuery } from '../hooks/useQuery'

function outcome({ result, myColor }: GameState) {
  if (!result) return null
  const won = result.winner === myColor
  const details = {
    score: `${won ? '+' : '−'}${formatPoints(result.margin ?? 0)}`,
    resign: won ? 'соперник сдался' : 'вы сдались',
    timeout: 'по времени',
  }
  return { won, text: `${won ? 'Победа' : 'Поражение'} · ${details[result.reason]}` }
}

function Record({ game, frames }: { game: GameState; frames: RecordFrame[] }) {
  const back = useBack('/history?tab=finished')
  const last = frames.length - 1
  const [move, setMove] = useState(last)
  // Соседний ход показываем движением, прыжок и перетаскивание — сразу.
  const [animated, setAnimated] = useState(false)
  const show = (next: number, animate: boolean) => {
    setAnimated(animate && Math.abs(next - move) === 1)
    setMove(next)
  }
  const frame = frames[move]!
  const result = outcome(game)
  const opponentColor = game.myColor === 'black' ? 'white' : 'black'
  const steps = [
    { label: 'В начало', to: 0, disabled: move === 0 },
    { label: 'Назад', to: move - 1, disabled: move === 0 },
    { label: 'Вперёд', to: move + 1, disabled: move === last },
    { label: 'В конец', to: last, disabled: move === last },
  ]

  return (
    <Page
      title="Просмотр партии"
      onBack={back}
      className="pb-3!"
      bottomClassName="gap-2 pb-4"
      bottom={
        <>
          <p className="type-small-strong text-center">Ход {move} из {last}</p>
          <input
            type="range"
            min={0}
            max={last}
            value={move}
            onChange={(event) => show(Number(event.target.value), false)}
            aria-label="Номер хода"
            className="record-range"
            style={{ '--progress': last ? move / last : 0 } as React.CSSProperties}
          />
          <div className="grid grid-cols-4 gap-1.25">
            {steps.map(({ label, to, disabled }) => (
              <button key={label} type="button" disabled={disabled} onClick={() => show(to, true)} className="type-small-strong h-11 cursor-pointer text-accent disabled:cursor-default disabled:text-ink-disabled">
                {label}
              </button>
            ))}
          </div>
        </>
      }
    >
      <div className="-mx-1 mt-3 flex flex-col gap-5">
        <PlayerRow game={game} color={opponentColor} recordCaptures={frame.captures[opponentColor]} />
        <Board size={game.size} stones={frame.stones} lastMove={frame.lastMove} animated={animated} className="w-full rounded-lg [--stone-time:120ms]" />
        <PlayerRow game={game} color={game.myColor} recordCaptures={frame.captures[game.myColor]} />
      </div>
      <div className="flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-center">
        {result && <p className={`type-section ${result.won ? 'text-positive' : 'text-negative'}`}>{result.text}</p>}
        <p className="type-small text-ink-secondary">
          {game.size}×{game.size} · Китайские правила · {formatTime(game.minutes)}
        </p>
      </div>
    </Page>
  )
}

export function RecordPage() {
  const { gameId = '' } = useParams()
  const back = useBack('/history?tab=finished')
  const record = useQuery(`record-${gameId}`, () => api.games.getRecord(gameId))
  if (record.data) return <Record key={gameId} {...record.data} />
  return (
    <Page title="Просмотр партии" onBack={back}>
      {record.loading ? (
        <Loading />
      ) : record.failed ? (
        <Message title="Не удалось открыть запись" text="Проверьте соединение и попробуйте снова">
          <Button variant="secondary" onClick={record.reload}>Повторить</Button>
        </Message>
      ) : (
        <Message title="Запись недоступна" text="Результат партии остался в истории">
          <ButtonLink to="/history?tab=finished" variant="secondary">К завершённым</ButtonLink>
        </Message>
      )}
    </Page>
  )
}
