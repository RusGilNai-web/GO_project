import { Outlet, useLocation } from 'react-router'
import { art, type ArtName } from '../../components/EmptyState'

type Layer = [image: ArtName, x: number, y: number, width: number, height: number]

const login: Layer[] = [
  ['mountains', 87, 65, 193, 153.2],
  ['branch', 224, 77, 116, 90.6],
  ['bowl-black', 47, 132, 132, 104.5],
  ['bowl-white', 167, 137, 130, 102.9],
]

/** Координаты слоёв на экране шириной 375 из макета. Между шагами слои плавно переезжают. */
const scenes: Record<string, Layer[]> = {
  '/login': login,
  '/register': [
    ['mountains', 130, 75, 196, 155.6],
    ['branch', 63, 77, 110, 85.9],
    ['bowl-black', 203, 134, 123, 97.4],
    ['bowl-white', 48, 127, 151, 119.5],
  ],
  '/register/confirm': [
    ['mountains', 53, 73, 196, 155.6],
    ['branch', 204, 75, 118, 92.2],
    ['bowl-black', 60, 133, 123, 97.4],
    ['bowl-white', 163, 124, 154, 121.9],
  ],
  '/register/nickname': login,
}

/** Общая сцена входа и регистрации: остаётся на месте, пока под ней меняются формы. */
export function AuthLayout() {
  const { pathname } = useLocation()
  return (
    <div className="relative mx-auto w-full max-w-[430px] overflow-x-clip">
      <div aria-hidden className="pointer-events-none absolute top-0 left-1/2 h-60 w-[375px] -translate-x-1/2">
        {(scenes[pathname] ?? login).map(([image, x, y, width, height]) => (
          <img
            key={image}
            src={art(image)}
            alt=""
            className="absolute max-w-none transition-all duration-475 ease-out motion-reduce:transition-none"
            style={{ left: x, top: y, width, height }}
          />
        ))}
      </div>
      <Outlet />
    </div>
  )
}
