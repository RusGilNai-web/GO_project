export const wait = (ms = 400) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Состояние для показа из адреса страницы, например `/games/darya?demo=undo`. Список — в README. */
export const demo = () => new URLSearchParams(location.search).get('demo')

export async function respond<T>(value: T): Promise<T> {
  await wait()
  if (demo() === 'offline') throw new Error('Нет соединения')
  return value
}
