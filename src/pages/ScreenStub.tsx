import { generatePath, Link } from 'react-router'
import { screens } from '../app/screens'

const demoParams = { inviteId: 'demo', playerId: 'demo', gameId: 'darya' }

/** Временная заглушка с навигацией. Заменяется настоящими экранами по мере вёрстки. */
export function ScreenStub({ title }: { title: string }) {
  return (
    <main className="mx-auto max-w-md p-4">
      <title>{`${title} — Тихий ход`}</title>
      <h1>{title}</h1>
      <p>Экран ещё не свёрстан.</p>
      <nav>
        <ul>
          {screens.map((screen) => (
            <li key={screen.path}>
              <Link to={generatePath(screen.path, demoParams)}>{screen.title}</Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  )
}
