import type { ReactNode } from 'react'
import { createBrowserRouter } from 'react-router'
import { HomePage } from '../pages/HomePage'
import { MatchPage } from '../pages/MatchPage'
import { ScreenStub } from '../pages/ScreenStub'
import { screens } from './screens'

/** Свёрстанные экраны. Остальные пути из `screens` показывают заглушку. */
const ready: Record<string, ReactNode> = {
  '/': <HomePage />,
  '/games/:gameId': <MatchPage />,
}

export const router = createBrowserRouter([
  ...screens.map(({ path, title }) => ({ path, element: ready[path] ?? <ScreenStub title={title} /> })),
  { path: '*', element: <ScreenStub title="Страница не найдена" /> },
])
