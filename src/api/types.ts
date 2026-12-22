export type Color = 'black' | 'white'
export type BoardSize = 9 | 13 | 19

/** x — столбец слева направо, y — строка сверху вниз, оба с нуля. */
export interface Point {
  x: number
  y: number
}

export interface Player {
  name: string
  kind: 'human' | 'bot'
}

export interface GameState {
  id: string
  size: BoardSize
  /** Построчно, size × size. */
  stones: (Color | null)[]
  players: Record<Color, Player>
  myColor: Color
  toMove: Color
  moveNumber: number
  lastMove: Point | null
  captures: Record<Color, number>
  /** Остаток времени в мс на момент `clockAt`; null — партия без времени. */
  clock: Record<Color, number> | null
  /** Date.now() в момент получения состояния. */
  clockAt: number
  phase: 'active' | 'paused' | 'scoring' | 'finished'
  canUndo: boolean
  lastMoveAgo: string
}

export type MoveError = 'occupied' | 'ko' | 'suicide' | 'not-your-turn'
export type MoveResult = { ok: true } | { ok: false; error: MoveError }

export type RequestAnswer = 'accepted' | 'declined'

/**
 * Контракт с сервером. Правила го, часы и очередь хода считает сервер, фронтенд только
 * показывает состояние. Когда появится бэкенд, нужна вторая реализация этого интерфейса.
 */
export interface GameApi {
  getCurrentGames(): Promise<GameState[]>
  /** Сразу отдаёт текущее состояние (null — партии нет), затем каждое изменение. */
  subscribe(gameId: string, onChange: (game: GameState | null) => void): () => void
  playMove(gameId: string, point: Point): Promise<MoveResult>
  pass(gameId: string): Promise<void>
  resign(gameId: string): Promise<void>
  /** Промис завершается, когда соперник ответил. Бот соглашается сразу. */
  requestUndo(gameId: string): Promise<RequestAnswer>
  requestPause(gameId: string): Promise<RequestAnswer>
  resume(gameId: string): Promise<void>
}
