import type { createBrowserRouter } from 'react-router'

type Router = ReturnType<typeof createBrowserRouter>
/** forward и back — экран выезжает справа и уезжает обратно, fade — экран сменяется на месте. */
type Kind = 'forward' | 'back' | 'fade' | 'none'

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const isAuth = (path: string) => /^\/(login|register)/.test(path)
let changingUntil = 0

/** Экран сейчас меняется целиком: отдельно анимировать закрытие окна на нём не нужно. */
export const isChangingScreen = () => performance.now() < changingUntil

function start(kind: Kind) {
  document.documentElement.dataset.nav = kind
  if (kind !== 'none') changingUntil = performance.now() + 400
}

function kindOf(from: string, to: string, replace: boolean): Kind {
  if (reducedMotion.matches || !to || to === from) return 'none'
  // У входа и регистрации своя сцена, она анимируется сама.
  if (isAuth(to)) return 'none'
  if (to === '/') return 'back'
  return replace ? 'fade' : 'forward'
}

/** Включает переходы для всех ссылок и navigate(), чтобы не указывать их на каждом экране. */
export function addNavigationMotion(router: Router) {
  const navigate = router.navigate.bind(router) as (to: unknown, options?: object) => Promise<void>
  const stripBase = (path: string) => path.replace(import.meta.env.BASE_URL.replace(/\/$/, ''), '') || '/'
  const current = () => stripBase(router.state.location.pathname)

  let index: number = history.state?.idx ?? 0

  router.navigate = ((to: unknown, options?: { replace?: boolean }) => {
    if (typeof to === 'number') return navigate(to)
    const target = typeof to === 'string' ? to : ((to as { pathname?: string } | null)?.pathname ?? '')
    index = (history.state?.idx ?? 0) + (options?.replace ? 0 : 1)
    const kind = kindOf(current(), target.split(/[?#]/)[0]!, Boolean(options?.replace))
    start(kind)
    return navigate(to, { ...options, viewTransition: kind !== 'none' })
  }) as Router['navigate']

  // Кнопка «Назад» браузера. React Router повторяет для неё переход, который был при открытии экрана.
  // Направление узнаём по номеру записи в истории, его ведёт сам React Router.
  window.addEventListener(
    'popstate',
    (event) => {
      const next = event.state?.idx ?? 0
      // Системный жест уже показал движение сам, второй раз его не проигрываем.
      const shown = 'hasUAVisualTransition' in event && event.hasUAVisualTransition
      start(shown || reducedMotion.matches ? 'none' : next < index ? 'back' : 'forward')
      index = next
    },
    { capture: true },
  )
}
