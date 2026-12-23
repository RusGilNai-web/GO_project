import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { api } from '../api'
import { Button, ButtonLink, TextLink } from '../components/Button'
import { MessageDialog } from '../components/Modal'
import { Page } from '../components/Page'
import { Board } from '../features/match/Board'
import { ScoreRows } from '../features/match/ScoreLines'
import { formatPoints } from '../format'
import { useGame } from '../hooks/useApi'
import { GameUnavailable } from './MatchPage'

export function ResultPage() {
  const { gameId = '' } = useParams()
  // key сбрасывает состояние реванша при переходе к итогу другой партии.
  return <Result key={gameId} gameId={gameId} />
}

function Result({ gameId }: { gameId: string }) {
  const navigate = useNavigate()
  const game = useGame(gameId)
  const [rematch, setRematch] = useState<'idle' | 'waiting' | 'declined'>('idle')
  if (game === null || (game && !game.result)) return <GameUnavailable />
  if (!game?.result) return null

  const { winner, reason, margin, rematchOffered } = game.result
  const opponent = game.players[game.myColor === 'black' ? 'white' : 'black']
  const won = winner === game.myColor
  const reasons = {
    score: `Преимущество в ${formatPoints(margin ?? 0)}`,
    resign: won ? 'Соперник сдался' : 'Вы сдались',
    timeout: won ? 'Время соперника истекло' : 'Ваше время истекло',
  }
  // По сдаче и времени счёта нет, поэтому разметку не показываем.
  const scored = reason === 'score' && game.scoring

  async function offer() {
    setRematch('waiting')
    const next = await api.games.requestRematch(gameId)
    if (next) navigate(`/games/${next.gameId}`, { replace: true })
    else setRematch('declined')
  }

  async function answer(accept: boolean) {
    const next = await api.games.answerRematch(gameId, accept)
    if (next) navigate(`/games/${next.gameId}`, { replace: true })
  }

  return (
    <Page
      title="Итог партии"
      onBack={() => navigate('/')}
      bottomClassName="gap-2 pb-4"
      bottom={
        <>
          {rematch === 'declined' ? (
            <p role="alert" className="type-section py-2 text-center">Соперник отказался от реванша</p>
          ) : (
            <Button disabled={rematch === 'waiting'} onClick={offer}>
              {rematch === 'waiting' ? 'Ждём ответа соперника' : 'Реванш'}
            </Button>
          )}
          <ButtonLink to="/" variant="secondary">На главную</ButtonLink>
          <TextLink to={`/history/${gameId}`}>Просмотреть партию</TextLink>
        </>
      }
    >
      <div className={`flex flex-col items-center text-center ${scored ? 'mt-1 gap-0.5' : 'mt-6 gap-1'}`}>
        <h2 className={`type-page ${won ? 'text-positive' : 'text-negative'}`}>{won ? 'Вы победили' : 'Вы проиграли'}</h2>
        <p className={scored ? 'type-small' : 'type-body'}>{reasons[reason]}</p>
      </div>
      <Board
        size={game.size}
        stones={game.stones}
        lastMove={scored ? null : game.lastMove}
        dead={scored ? scored.dead : undefined}
        territory={scored ? scored.territory : undefined}
        className={`shared-board -mx-1 mb-3.5 rounded-lg ${scored ? 'mt-3.75' : 'mt-8.75'}`}
      />
      {scored && <ScoreRows game={game} />}
      {rematchOffered && (
        <MessageDialog title="Сыграть ещё раз?" text={`${opponent.name} предлагает реванш`}>
          <Button onClick={() => answer(true)}>Принять</Button>
          <Button variant="secondary" onClick={() => answer(false)}>Отклонить</Button>
        </MessageDialog>
      )}
    </Page>
  )
}
