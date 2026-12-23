import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { api } from '../api'
import type { Point } from '../api/types'
import { Button, TextButton } from '../components/Button'
import { MessageDialog } from '../components/Modal'
import { Page } from '../components/Page'
import { PlayableBoard } from '../features/match/PlayableBoard'
import { ScoreColumns } from '../features/match/ScoreLines'
import { useGame } from '../hooks/useApi'
import { GameUnavailable } from './MatchPage'

export function ScoringPage() {
  const { gameId = '' } = useParams()
  const navigate = useNavigate()
  const current = useGame(gameId)
  // Пока экран меняется на партию или итог, оставляем последнюю разметку, чтобы не мигать пустотой.
  const [marked, setMarked] = useState(current)
  if (current?.scoring && current !== marked) setMarked(current)
  const game = current?.scoring ? current : current && marked
  const [selected, setSelected] = useState<Point | null>(null)
  const [checking, setChecking] = useState(false)

  const phase = current?.phase
  useEffect(() => {
    if (phase === 'finished') navigate(`/games/${gameId}/result`, { replace: true })
    if (phase === 'active' || phase === 'paused') navigate(`/games/${gameId}`, { replace: true })
  }, [phase, gameId, navigate])

  if (game === null) return <GameUnavailable />
  if (!game?.scoring) return null

  const { myConfirmed, opponent } = game.scoring
  const hint = myConfirmed
    ? ['Вы подтвердили счёт', 'Ждём ответа соперника']
    : opponent === 'changed'
      ? ['Соперник изменил разметку', 'Проверьте группы ещё раз']
      : ['Нажмите на группу, чтобы отметить её мёртвой']

  return (
    <Page
      title="Подсчёт очков"
      onBack={() => navigate('/')}
      bottomClassName="gap-1 pb-4"
      bottom={
        <>
          <Button
            disabled={myConfirmed}
            onClick={() => {
              setChecking(false)
              void api.games.confirmScore(gameId)
            }}
          >
            {myConfirmed ? 'Результат отправлен' : 'Подтвердить результат'}
          </Button>
          <TextButton onClick={() => api.games.returnToGame(gameId)}>Вернуться к игре</TextButton>
        </>
      }
    >
      <div className="mt-5 min-h-26">
        <ScoreColumns game={game} />
      </div>
      <div className="-mx-1 mt-5">
        <PlayableBoard
          game={game}
          selected={selected}
          previewColor={null}
          disabled={myConfirmed}
          onSelect={setSelected}
          onPoint={(point) => {
            setSelected(point)
            void api.games.toggleDead(gameId, point)
          }}
        />
      </div>
      <div role="status" className="type-small flex min-h-16 flex-1 pt-4 flex-col items-center justify-center text-center text-ink-secondary">
        <div key={hint[0]} className="animate-appear">
          {hint.map((line) => <p key={line}>{line}</p>)}
        </div>
      </div>

      {opponent === 'disagreed' && !checking && (
        <MessageDialog title="Соперник не согласен" text="Можно продолжить игру или ещё раз проверить группы" onClose={() => setChecking(true)}>
          <Button onClick={() => api.games.returnToGame(gameId)}>Вернуться к игре</Button>
          <Button variant="secondary" onClick={() => setChecking(true)}>Проверить группы</Button>
        </MessageDialog>
      )}
    </Page>
  )
}
