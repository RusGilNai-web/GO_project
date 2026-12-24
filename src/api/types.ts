export type Color = 'black' | 'white'
export type BoardSize = 9 | 13 | 19
export type AvatarId =
  | 'default' | 'koi' | 'crane' | 'bamboo' | 'fuji' | 'teapot' | 'fan' | 'stones' | 'persimmon' | 'pine'

/** x — столбец слева направо, y — строка сверху вниз, оба с нуля. */
export interface Point {
  x: number
  y: number
}

export interface Player {
  name: string
  kind: 'human' | 'bot'
  avatar?: AvatarId
}

export interface GameSettings {
  size: BoardSize
  color: Color | 'random'
  /** Минут на игрока, null — без времени. */
  minutes: number | null
  /** Получатель форы играет чёрными. */
  handicap: { stones: number; to: 'me' | 'opponent' } | null
}

export interface SideScore {
  stones: number
  points: number
  komi: number
  total: number
}

export interface Scoring {
  /** Индексы камней, отмеченных мёртвыми. */
  dead: number[]
  territory: (Color | null)[]
  score: Record<Color, SideScore>
  myConfirmed: boolean
  opponent: 'waiting' | 'changed' | 'disagreed'
}

export interface GameResult {
  winner: Color
  reason: 'score' | 'resign' | 'timeout'
  /** Разница очков, есть только при подсчёте. */
  margin: number | null
  date: string
  rematchOffered: boolean
}

export type Connection = 'online' | 'lost' | 'move-unknown' | 'syncing' | 'move-rejected' | 'opponent-lost'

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
  komi: number
  minutes: number | null
  /** Остаток времени в мс на момент `clockAt`; null — партия без времени. */
  clock: Record<Color, number> | null
  /** Date.now() в момент получения состояния. */
  clockAt: number
  phase: 'active' | 'paused' | 'scoring' | 'finished'
  canUndo: boolean
  /** Предыдущий ход — пас соперника: ещё один пас начнёт подсчёт. */
  opponentPassed: boolean
  /** Запрос соперника, который ждёт ответа. */
  incoming: 'undo' | 'pause' | null
  connection: Connection
  lastMoveAgo: string
  scoring: Scoring | null
  result: GameResult | null
}

/** Позиция после хода: из них состоит запись партии. */
export interface RecordFrame {
  stones: (Color | null)[]
  lastMove: Point | null
  captures: Record<Color, number>
}

export interface User {
  id: number
  name: string
  avatar: AvatarId
}

export interface PlayerProfile extends User {
  wins: number
  losses: number
  isFriend: boolean
}

export interface Invite {
  id: string
  settings: GameSettings
  komi: number
  /** null — приглашение от гостя. */
  from: User | null
  /** null — приглашение по QR или ссылке, без адресата. */
  to: User | null
  expiresAt: number
  status: 'pending' | 'accepted' | 'expired' | 'cancelled' | 'taken'
  isMine: boolean
  gameId: string | null
}

export interface Notification {
  id: string
  kind: 'invite' | 'friend-request' | 'move' | 'info'
  title: string
  time: string
  unread: boolean
  avatar: AvatarId | null
  /** Куда ведёт нажатие. */
  link: string | null
  /** Для запроса в друзья. */
  userId: number | null
}

/** Ожидаемый отказ сервера. Сбой сети — это отклонённый промис. */
export type Result<E extends string, T = object> = ({ ok: true } & T) | { ok: false; error: E }

export type MoveError = 'occupied' | 'ko' | 'suicide' | 'not-your-turn'
export type RequestAnswer = 'accepted' | 'declined'
export type FriendRequestError = 'not-found' | 'self' | 'already-friend' | 'already-sent' | 'incoming' | 'server'

type Unsubscribe = () => void

/**
 * Контракт с сервером. Правила го, часы, счёт и очередь хода считает сервер, фронтенд
 * только показывает состояние. Для бэкенда нужна вторая реализация интерфейса `Api`.
 */
export interface GamesApi {
  getAll(): Promise<{ current: GameState[]; finished: GameState[] }>
  createWithBot(settings: GameSettings, level: string): Promise<{ gameId: string }>
  /** Сразу отдаёт текущее состояние (null — партии нет), затем каждое изменение. */
  subscribe(gameId: string, onChange: (game: GameState | null) => void): Unsubscribe
  playMove(gameId: string, point: Point): Promise<Result<MoveError>>
  pass(gameId: string): Promise<void>
  resign(gameId: string): Promise<void>
  /** Промис завершается, когда соперник ответил. Бот соглашается сразу. */
  requestUndo(gameId: string): Promise<RequestAnswer>
  requestPause(gameId: string): Promise<RequestAnswer>
  answerRequest(gameId: string, accept: boolean): Promise<void>
  resume(gameId: string): Promise<void>
  reconnect(gameId: string): Promise<void>
  toggleDead(gameId: string, point: Point): Promise<void>
  confirmScore(gameId: string): Promise<void>
  returnToGame(gameId: string): Promise<void>
  /** null — соперник отказался. */
  requestRematch(gameId: string): Promise<{ gameId: string } | null>
  answerRematch(gameId: string, accept: boolean): Promise<{ gameId: string } | null>
  getRecord(gameId: string): Promise<{ game: GameState; frames: RecordFrame[] } | null>
}

export interface SessionApi {
  getUser(): User | null
  subscribe(onChange: () => void): Unsubscribe
  login(email: string, password: string): Promise<Result<'wrong-credentials'>>
  requestCode(email: string, password: string): Promise<Result<'email-taken'>>
  resendCode(email: string): Promise<void>
  confirmCode(email: string, code: string): Promise<Result<'wrong-code' | 'expired-code'>>
  /** Завершает регистрацию и открывает сессию. */
  setNickname(name: string): Promise<Result<'name-taken'>>
  updateProfile(changes: Pick<User, 'name' | 'avatar'>): Promise<Result<'name-taken'>>
  logout(): Promise<void>
}

export interface PlayersApi {
  getFriends(): Promise<{ friends: User[]; requests: User[] }>
  answerRequest(userId: number, accept: boolean): Promise<void>
  sendRequest(userId: number): Promise<Result<FriendRequestError>>
  getProfile(userId: number): Promise<PlayerProfile | null>
}

export interface InvitesApi {
  create(settings: GameSettings, friendId: number | null): Promise<{ inviteId: string }>
  subscribe(inviteId: string, onChange: (invite: Invite | null) => void): Unsubscribe
  cancel(inviteId: string): Promise<void>
  join(inviteId: string): Promise<Result<'unavailable' | 'taken', { gameId: string }>>
  /** Действующее личное приглашение для баннера на главной. */
  getIncoming(): Promise<Invite | null>
}

export interface NotificationsApi {
  getAll(): Promise<Notification[]>
  markRead?(id: string): Promise<void>
}

export interface Api {
  games: GamesApi
  session: SessionApi
  players: PlayersApi
  invites: InvitesApi
  notifications: NotificationsApi
}
