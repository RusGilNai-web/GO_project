import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import type { Color } from '../api/types'
import { Button } from '../components/Button'
import { Page } from '../components/Page'
import { Board, type BoardMark } from '../features/match/Board'
import { parsePoint } from '../features/match/coordinates'
import { rulesSteps, type RulesPosition, type RulesStep } from '../features/rulesSteps'
import { useFrames } from '../hooks/useFrames'

const SIZE = 9
const list = (names = '') => names.split(' ').filter(Boolean)
const point = (name: string) => parsePoint(name, SIZE)
const indexOf = (name: string) => point(name).y * SIZE + point(name).x

function toBoard(position: RulesPosition) {
  const stones: (Color | null)[] = Array(SIZE * SIZE).fill(null)
  for (const color of ['black', 'white'] as const) {
    for (const name of list(position[color])) stones[indexOf(name)] = color
  }
  // В учебной позиции стена чёрных делит доску: пустые точки левее неё чёрные, правее — белые.
  const territory = stones.map((stone, i) => {
    if (!position.showTerritory || stone) return null
    const row = Math.floor(i / SIZE) * SIZE
    const wall = stones.lastIndexOf('black', row + SIZE - 1)
    return i < wall ? ('black' as const) : ('white' as const)
  })
  const marks: BoardMark[] = [
    ...list(position.liberties).map((name) => ({ point: point(name), kind: 'liberty' as const })),
    ...list(position.ko).map((name) => ({ point: point(name), kind: 'ko' as const })),
  ]
  return {
    stones,
    territory,
    marks,
    dead: list(position.dead).map(indexOf),
    accent: list(position.accent).map(indexOf),
    lastMove: position.lastMove ? point(position.lastMove) : null,
    preview: position.preview ? { point: point(position.preview), color: 'black' as const } : null,
  }
}

/** Разыгрывает пример один раз и оставляет итоговую позицию. */
function useExample(step: RulesStep, play: boolean) {
  const waits = useMemo(() => step.frames.map(({ wait }) => wait), [step])
  const frame = useFrames(waits, play)
  return useMemo(
    () => toBoard(step.frames.slice(0, frame).reduce<RulesPosition>((position, next) => ({ ...position, ...next }), step.start)),
    [step, frame],
  )
}

function Example({ step, play }: { step: RulesStep; play: boolean }) {
  const last = step === rulesSteps.at(-1)
  return (
    <>
      <Board
        size={SIZE}
        animated
        {...useExample(step, play)}
        className="mx-auto mt-[clamp(8px,calc((100dvh-690px)*0.36),44px)] w-full max-w-[319px] rounded-[14px] [--stone-time:255ms]"
      />
      <div aria-live="polite" className={`mt-8 flex flex-col gap-2.5 ${play ? 'animate-appear [animation-duration:200ms]' : ''}`}>
        <h2 className="type-compact">{step.title}</h2>
        <p className="type-body">{step.text}</p>
        {last && (
          <div className={`mt-2 ${play ? 'animate-rise [animation-delay:180ms] [animation-duration:220ms]' : ''}`}>
            <p className="type-section text-accent">Чёрные выиграли на 0,5 очка</p>
            <p className="type-small text-ink-secondary">Чёрные 44&ensp;·&ensp;Белые 37 + 6,5 = 43,5</p>
          </div>
        )}
      </div>
    </>
  )
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

export function RulesPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const number = Math.min(rulesSteps.length, Math.max(1, Number(params.get('step')) || 1))
  const last = number === rulesSteps.length
  // Назад возвращает уже разыгранный пример.
  const [play, setPlay] = useState(!reducedMotion.matches)
  function goTo(next: number) {
    setPlay(next > number && !reducedMotion.matches)
    setParams({ step: String(next) }, { replace: true })
  }

  return (
    <Page
      title="Правила игры в го"
      onBack={() => (number > 1 ? goTo(number - 1) : navigate('/'))}
      right={<span className="type-small-strong text-ink-secondary">{number} из {rulesSteps.length}</span>}
      bottom={<Button onClick={() => (last ? navigate('/') : goTo(number + 1))}>{last ? 'На главную' : 'Дальше'}</Button>}
    >
      <Example key={number} step={rulesSteps[number - 1]!} play={play} />
    </Page>
  )
}
