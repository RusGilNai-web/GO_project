import type {
  Api, GameState, Invite, MoveError, Notification, PlayerProfile, RecordFrame,
  RequestAnswer, Result, User,
} from './types'

/** Only this adapter knows about HTTP, authentication and WebSocket. */
const base = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')
const tokenKey = 'goshka:api-token'
const userKey = 'goshka:api-user'
let token = localStorage.getItem(tokenKey) ?? ''
let currentUser: User | null = null
try { currentUser = JSON.parse(localStorage.getItem(userKey) ?? 'null') as User | null } catch { /* corrupted cache */ }
const listeners = new Set<() => void>()
let ready: Promise<void> | null = null

function setUser(user: User | null, nextToken?: string) {
  if (nextToken) {
    token = nextToken
    localStorage.setItem(tokenKey, token)
  }
  currentUser = user
  if (user) localStorage.setItem(userKey, JSON.stringify(user))
  else localStorage.removeItem(userKey)
  for (const listener of listeners) listener()
}

async function raw<T>(path: string, method = 'GET', body?: unknown, auth = true): Promise<T> {
  const headers: Record<string, string> = {}
  if (auth && token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(base + '/api' + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new HttpError(response.status)
  return response.json() as Promise<T>
}
class HttpError extends Error {
  constructor(public status: number) { super(`HTTP ${status}`) }
}
type Session = { token: string; user: User | null }
type LoginResult = Result<'wrong-credentials', Session>
type RegistrationResult = Result<'name-taken', Session>

function ensureSession(): Promise<void> {
  if (ready) return ready
  ready = (async () => {
    if (token) {
      try {
        const { user } = await raw<{user: User | null}>('/session')
        setUser(user)
        return
      } catch (e) {
        if (!(e instanceof HttpError) || e.status !== 401) throw e
      }
    }
    const session = await raw<Session>('/session/guest', 'POST', undefined, false)
    setUser(session.user, session.token)
  })().catch(error => { ready = null; throw error })
  return ready
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  await ensureSession()
  try {
    return await raw<T>(path, method, body)
  } catch (e) {
    if (!(e instanceof HttpError) || e.status !== 401) throw e
    ready = null
    await ensureSession()
    return raw<T>(path, method, body)
  }
}

const post = <T>(path: string, body?: unknown) => request<T>(path, 'POST', body)
const gamePath = (id: string) => '/games/' + encodeURIComponent(id)
const invitePath = (id: string) => '/invites/' + encodeURIComponent(id)

type Versioned = GameState & { version: number; scoring: (GameState['scoring'] & { revision: number }) | null }
const gameCache = new Map<string, Versioned>()
const actionStateListeners = new Map<string, Set<(game: Versioned) => void>>()
type ActionKind = 'move' | 'pass' | 'resign' | 'undo' | 'pause' | 'rematch' | 'answer' |
  'answer-rematch' | 'resume' | 'toggle-dead' | 'confirm-score' | 'return-to-game'
type Answer = { answer?: RequestAnswer; requestId?: string; gameId?: string | null; game?: Versioned }
type ActionResult = Result<string, Answer>
const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

async function action(id: string, kind: ActionKind, extra: Record<string, unknown> = {}) {
  const state = gameCache.get(id)
  const actionId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
  const result = await post<ActionResult>(gamePath(id) + '/actions', {
    kind, actionId,
    ...((kind === 'move' || kind === 'pass') && state ? { version: state.version } : {}),
    ...((kind === 'toggle-dead' || kind === 'confirm-score') && state?.scoring
      ? { revision: state.scoring.revision } : {}),
    ...extra,
  })
  // The HTTP response contains the authoritative position after commit. If a
  // newer WS frame has already arrived, ignore the delayed HTTP snapshot.
  if (result.ok && result.game?.id === id && result.game.version > (gameCache.get(id)?.version ?? -1)) {
    const game = { ...result.game, clockAt: Date.now() }
    gameCache.set(id, game)
    for (const listener of actionStateListeners.get(id) ?? []) listener(game)
  }
  return result
}

async function simpleAction(id: string, kind: ActionKind, extra?: Record<string, unknown>) {
  const result = await action(id, kind, extra)
  if (!result.ok && result.error !== 'score_changed' && result.error !== 'not-your-turn')
    throw new Error(result.error)
}

async function awaitAnswer(id: string, result: ActionResult): Promise<{ answer: RequestAnswer; gameId?: string | null }> {
  if (!result.ok) return { answer: 'declined' }
  if (!result.requestId) return { answer: result.answer ?? 'declined', gameId: result.gameId }
  const until = Date.now() + 50000
  while (Date.now() < until) {
    await delay(500)
    const r = await request<{answer: RequestAnswer | 'pending'; gameId?: string | null}>(
      gamePath(id) + '/requests/' + encodeURIComponent(result.requestId),
    )
    if (r.answer !== 'pending') return { answer: r.answer, gameId: r.gameId }
  }
  return { answer: 'declined' }
}

const reconnectors = new Map<string, Set<() => void>>()
function subscribe<T>(kind: 'games' | 'invites', id: string, onChange: (value: T | null) => void) {
  let stopped = false
  let ws: WebSocket | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let last: T | null = null
  let attempts = 0
  let connecting = false
  const key = kind + '/' + id
  function retry() {
    if (stopped) return
    clearTimeout(timer)
    timer = setTimeout(connect, Math.min(5000, 400 * 2 ** Math.min(attempts++, 4)))
  }
  function markLost() {
    if (kind === 'games' && last) {
      last = { ...last, connection: 'lost' } as unknown as T
      onChange(last)
    }
  }
  function onActionState(game: Versioned) {
    if (stopped || kind !== 'games' || !last) return
    // HTTP confirms board changes, not WS connectivity/presence. Preserve
    // the connection indicator until a fresh socket frame changes it.
    const connection = (last as unknown as Versioned).connection
    const next = { ...game, connection: connection === 'lost' || game.phase === 'active' ? connection : game.connection }
    last = next as unknown as T
    onChange(last)
  }
  async function connect() {
    if (stopped || connecting || ws) return
    connecting = true
    try {
      await ensureSession()
      if (stopped) return
      const url = new URL(base + '/ws/' + kind + '/' + encodeURIComponent(id), location.origin)
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
      const socket = new WebSocket(url)
      ws = socket
      socket.onopen = () => {
        if (!stopped) socket.send(JSON.stringify({ token }))
      }
      socket.onmessage = event => {
        if (stopped || socket !== ws) return
        try {
          let next = JSON.parse(event.data as string) as T | null
          if (kind === 'games' && next) {
            // Server owns the clock balance; local clock is used only for display.
            const game = { ...next, clockAt: Date.now() } as unknown as Versioned
            // HTTP and WS are independent transports and may arrive out of order.
            if (game.version < (gameCache.get(id)?.version ?? -1)) return
            gameCache.set(id, game)
            next = game as unknown as T
          }
          last = next
          attempts = 0
          onChange(next)
        } catch { socket.close() }
      }
      socket.onclose = event => {
        if (socket !== ws) return
        ws = null
        if (stopped) return
        if (event.code === 4401) ready = null
        markLost()
        retry()
      }
      socket.onerror = () => { socket.close() }
    } catch { markLost(); retry() }
    finally { connecting = false }
  }
  function reconnect() {
    if (stopped) return
    clearTimeout(timer)
    const old = ws
    ws = null
    old?.close()
    void connect()
  }
  const set = reconnectors.get(key) ?? new Set()
  set.add(reconnect)
  reconnectors.set(key, set)
  if (kind === 'games') {
    const listeners = actionStateListeners.get(id) ?? new Set()
    listeners.add(onActionState)
    actionStateListeners.set(id, listeners)
  }
  void connect()
  return () => {
    stopped = true
    clearTimeout(timer)
    ws?.close()
    set.delete(reconnect)
    if (!set.size) reconnectors.delete(key)
    if (kind === 'games') {
      const listeners = actionStateListeners.get(id)
      listeners?.delete(onActionState)
      if (!listeners?.size) actionStateListeners.delete(id)
    }
  }
}

export const httpApi: Api = {
  session: {
    getUser: () => currentUser,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
    async login(email, password) {
      const result = await post<LoginResult>('/session/login', { email, password })
      if (result.ok) setUser(result.user, result.token)
      return result
    },
    requestCode: (email, password) => post('/session/code', { email, password }),
    async resendCode(email) { await post('/session/resend', { email }) },
    confirmCode: (email, code) => post('/session/confirm', { email, code }),
    async setNickname(name) {
      const result = await post<RegistrationResult>('/session/nickname', { name })
      if (result.ok) setUser(result.user, result.token)
      return result
    },
    async updateProfile(changes) {
      const result = await post<Result<'name-taken', {user: User}>>('/session/profile', changes)
      if (result.ok) setUser(result.user)
      return result
    },
    async logout() {
      const result = await post<Session>('/session/logout')
      setUser(result.user, result.token)
      gameCache.clear()
    },
  },
  games: {
    getAll: () => request('/games'),
    createWithBot: (settings, level) => post('/games/bot', { settings, level }),
    subscribe: (id, onChange) => subscribe<Versioned>('games', id, onChange),
    async playMove(id, point): Promise<Result<MoveError>> {
      const result = await action(id, 'move', { point })
      if (result.ok) return { ok: true }
      const error = result.error
      if (error === 'occupied' || error === 'ko' || error === 'suicide' || error === 'not-your-turn')
        return { ok: false, error }
      return { ok: false, error: 'not-your-turn' }
    },
    pass: id => simpleAction(id, 'pass'),
    resign: id => simpleAction(id, 'resign'),
    async requestUndo(id) { return (await awaitAnswer(id, await action(id, 'undo'))).answer },
    async requestPause(id) { return (await awaitAnswer(id, await action(id, 'pause'))).answer },
    answerRequest: (id, accept) => simpleAction(id, 'answer', { accept }),
    resume: id => simpleAction(id, 'resume'),
    async reconnect(id) {
      for (const reconnect of reconnectors.get('games/' + id) ?? []) reconnect()
    },
    toggleDead: (id, point) => simpleAction(id, 'toggle-dead', { point }),
    confirmScore: id => simpleAction(id, 'confirm-score'),
    returnToGame: id => simpleAction(id, 'return-to-game'),
    async requestRematch(id) {
      const { gameId } = await awaitAnswer(id, await action(id, 'rematch'))
      return gameId ? { gameId } : null
    },
    async answerRematch(id, accept) {
      const result = await action(id, 'answer-rematch', { accept })
      return result.ok && result.gameId ? { gameId: result.gameId } : null
    },
    getRecord: id => request<{ game: GameState; frames: RecordFrame[] } | null>(gamePath(id) + '/record'),
  },
  invites: {
    create: (settings, friendId) => post('/invites', { settings, friendId }),
    subscribe: (id, onChange) => subscribe<Invite>('invites', id, onChange),
    async cancel(id) { await post(invitePath(id) + '/cancel') },
    join: id => post(invitePath(id) + '/join'),
    getIncoming: () => request('/invites/incoming'),
  },
  players: {
    getFriends: () => request('/players/friends'),
    async answerRequest(userId, accept) { await post(`/players/${userId}/answer`, { accept }) },
    sendRequest: userId => post(`/players/${userId}/request`),
    getProfile: userId => request<PlayerProfile | null>(`/players/${userId}`),
  },
  notifications: {
    getAll: () => request<Notification[]>('/notifications'),
    async markRead(id) { await post('/notifications/' + encodeURIComponent(id) + '/read') },
  },
}

// Resolve a cached or guest session before user interaction; retries are possible on failure.
export function initializeHttpApi() { void ensureSession().catch(() => {}) }
