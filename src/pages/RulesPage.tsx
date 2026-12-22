import { useNavigate, useSearchParams } from 'react-router'
import type { Color } from '../api/types'
import { Button } from '../components/Button'
import { Page } from '../components/Page'
import { Board } from '../features/match/Board'
import { parsePoint } from '../features/match/coordinates'
import { rulesSteps, type RulesStep } from '../features/rulesSteps'

const SIZE = 9
const indexOf = (name: string) => {
  const { x, y } = parsePoint(name, SIZE)
  return y * SIZE + x
}

function toBoard(step: RulesStep) {
  const stones: (Color | null)[] = Array(SIZE * SIZE).fill(null)
  for (const color of ['black', 'white'] as const) {
    for (const name of step[color].split(' ').filter(Boolean)) stones[indexOf(name)] = color
  }
  const dead = step.dead?.map(indexOf) ?? []
  // В учебной позиции стена чёрных делит доску: пустые точки левее неё чёрные, правее — белые.
  const territory = stones.map((stone, i) => {
    if (!step.showTerritory || stone) return null
    const row = Math.floor(i / SIZE) * SIZE
    const wall = stones.lastIndexOf('black', row + SIZE - 1)
    return i < wall ? ('black' as const) : ('white' as const)
  })
  return { stones, dead, territory }
}

export function RulesPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const number = Math.min(rulesSteps.length, Math.max(1, Number(params.get('step')) || 1))
  const step = rulesSteps[number - 1]!
  const last = number === rulesSteps.length
  const goTo = (next: number) => setParams({ step: String(next) }, { replace: true })
  const { stones, dead, territory } = toBoard(step)

  return (
    <Page
      title="Правила игры в го"
      onBack={() => (number > 1 ? goTo(number - 1) : navigate('/'))}
      right={<span className="type-small-strong text-ink-secondary">{number} из {rulesSteps.length}</span>}
      bottom={<Button onClick={() => (last ? navigate('/') : goTo(number + 1))}>{last ? 'На главную' : 'Дальше'}</Button>}
    >
      <Board
        size={SIZE}
        stones={stones}
        lastMove={step.lastMove ? parsePoint(step.lastMove, SIZE) : null}
        preview={step.preview}
        marks={step.marks}
        dead={dead}
        territory={territory}
        className="mx-auto mt-[clamp(8px,calc((100dvh-690px)*0.36),44px)] w-full max-w-[319px] rounded-[14px]"
      />
      <div aria-live="polite" className="mt-8 flex flex-col gap-2.5">
        <h2 className="type-compact">{step.title}</h2>
        <p className="type-body">{step.text}</p>
        {last && (
          <div className="mt-2">
            <p className="type-section text-accent">Чёрные выиграли на 0,5 очка</p>
            <p className="type-small text-ink-secondary">Чёрные 44&ensp;·&ensp;Белые 37 + 6,5 = 43,5</p>
          </div>
        )}
      </div>
    </Page>
  )
}
