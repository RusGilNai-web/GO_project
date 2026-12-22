import { createBrowserRouter } from 'react-router'
import { ScreenStub } from '../pages/ScreenStub'
import { screens } from './screens'

export const router = createBrowserRouter([
  ...screens.map(({ path, title }) => ({ path, element: <ScreenStub title={title} /> })),
  { path: '*', element: <ScreenStub title="Страница не найдена" /> },
])
