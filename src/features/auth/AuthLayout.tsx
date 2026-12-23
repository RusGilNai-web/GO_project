import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { art, type ArtName } from '../../components/EmptyState'

type Box = [x: number, y: number, width: number, height: number]

interface Scene {
  mountains: Box
  branch: Box
  black: Box
  white: Box
  /** Какая чаша стоит слева: оттуда она входит и туда же уходит. */
  left: 'black' | 'white'
}

const login: Scene = {
  mountains: [87, 65, 193, 153.2],
  branch: [224, 77, 116, 90.6],
  black: [47, 132, 132, 104.5],
  white: [167, 137, 130, 102.9],
  left: 'black',
}

/** Координаты слоёв на экране шириной 375 из макета. */
const scenes: Record<string, Scene> = {
  '/login': login,
  '/register': {
    mountains: [130, 75, 196, 155.6],
    branch: [63, 77, 110, 85.9],
    black: [203, 134, 123, 97.4],
    white: [48, 127, 151, 119.5],
    left: 'white',
  },
  '/register/confirm': {
    mountains: [53, 73, 196, 155.6],
    branch: [204, 75, 118, 92.2],
    black: [60, 133, 123, 97.4],
    white: [163, 124, 154, 121.9],
    left: 'black',
  },
  '/register/nickname': login,
}

function Layer({ image, box: [left, top, width, height], className }: { image: ArtName; box: Box; className: string }) {
  return <img src={art(image)} alt="" className={`absolute max-w-none ${className}`} style={{ left, top, width, height }} />
}

const LEAVE_TIME = 235

/** Общая сцена входа и регистрации. Между шагами чаши расходятся к краям и возвращаются на новые места. */
export function AuthLayout() {
  const { pathname } = useLocation()
  const [shown, setShown] = useState(pathname)
  const leaving = shown !== pathname

  // Быстрый переход отменяет прошлый таймер, и сразу появляется нужный шаг.
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setShown(pathname), LEAVE_TIME)
    return () => clearTimeout(timer)
  }, [leaving, pathname])

  const scene = scenes[shown] ?? login
  return (
    <div className="relative mx-auto w-full max-w-[430px] overflow-x-clip">
      <div
        key={shown}
        aria-hidden
        data-leaving={leaving || undefined}
        className="auth-scene pointer-events-none absolute top-0 left-1/2 h-60 w-[375px] -translate-x-1/2"
      >
        <Layer image="mountains" box={scene.mountains} className="scene-mountains" />
        <Layer image="branch" box={scene.branch} className="scene-branch" />
        <Layer image="bowl-black" box={scene.black} className={scene.left === 'black' ? 'scene-left' : 'scene-right'} />
        <Layer image="bowl-white" box={scene.white} className={scene.left === 'white' ? 'scene-left' : 'scene-right'} />
      </div>
      <Outlet />
    </div>
  )
}
