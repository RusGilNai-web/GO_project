import type { GameApi, GameState, Point } from '../types'
import { demoGames } from './games'
import { applyMove, opposite } from './rules'

interface Entry {
  game: GameState
  history: GameState[]
  passes: number
  listeners: Set<(game: GameState | null) => void>
  reply?: ReturnType<typeof setTimeout>
}

const REPLY_DELAY = 1500
const entries = new Map<string, Entry>(
  demoGames.map((game) => [game.id, { game, history: [], passes: 0, listeners: new Set() }]),
)

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function find(id: string) {
  const entry = entries.get(id)
  if (!entry) throw new Error(`Партия ${id} не найдена`)
  return entry
}

/** Остаток времени на сейчас: идут только часы того, чей ход. */
function clockNow({ clock, clockAt, phase, toMove }: GameState) {
  if (!clock || phase !== 'active') return clock
  return { ...clock, [toMove]: Math.max(0, clock[toMove] - (Date.now() - clockAt)) }
}

function update(entry: Entry, patch: Partial<GameState>) {
  entry.game = { ...entry.game, clock: clockNow(entry.game), clockAt: Date.now(), ...patch }
  for (const listener of entry.listeners) listener(entry.game)
  scheduleReply(entry)
}

function advance(entry: Entry, patch: Partial<GameState>) {
  entry.history.push(entry.game)
  update(entry, {
    toMove: opposite(entry.game.toMove),
    moveNumber: entry.game.moveNumber + 1,
    canUndo: true,
    ...patch,
  })
}

function play(entry: Entry, point: Point) {
  const { game, history } = entry
  const result = applyMove(game.stones, game.size, point, game.toMove, history.at(-1)?.stones ?? null)
  if ('error' in result) return result.error
  entry.passes = 0
  advance(entry, {
    stones: result.stones,
    lastMove: point,
    captures: { ...game.captures, [game.toMove]: game.captures[game.toMove] + result.captured },
  })
  return null
}

function doPass(entry: Entry) {
  entry.passes += 1
  advance(entry, entry.passes >= 2 ? { lastMove: null, phase: 'scoring' } : { lastMove: null })
}

/** Соперник отвечает случайным допустимым ходом, а на пас — пасом. */
function scheduleReply(entry: Entry) {
  clearTimeout(entry.reply)
  const { game } = entry
  if (game.phase !== 'active' || game.toMove === game.myColor || entry.listeners.size === 0) return
  entry.reply = setTimeout(() => {
    if (entry.passes > 0) return doPass(entry)
    const free = game.stones.flatMap((stone, i) => (stone === null ? [i] : []))
    while (free.length > 0) {
      const [index] = free.splice(Math.floor(Math.random() * free.length), 1)
      if (play(entry, { x: index! % game.size, y: Math.floor(index! / game.size) }) === null) return
    }
    doPass(entry)
  }, REPLY_DELAY)
}

async function opponentAnswers(entry: Entry) {
  if (entry.game.players[opposite(entry.game.myColor)].kind === 'human') await wait(REPLY_DELAY)
}

export const mockApi: GameApi = {
  async getCurrentGames() {
    // ?demo=empty показывает главную без незавершённых партий.
    if (new URLSearchParams(location.search).get('demo') === 'empty') return []
    return [...entries.values()].map((entry) => entry.game).filter((game) => game.phase !== 'finished')
  },

  subscribe(gameId, onChange) {
    const entry = entries.get(gameId)
    if (!entry) {
      onChange(null)
      return () => {}
    }
    entry.game = { ...entry.game, clockAt: entry.listeners.size ? entry.game.clockAt : Date.now() }
    entry.listeners.add(onChange)
    onChange(entry.game)
    scheduleReply(entry)
    return () => {
      entry.listeners.delete(onChange)
      if (entry.listeners.size === 0) {
        clearTimeout(entry.reply)
        entry.game = { ...entry.game, clock: clockNow(entry.game), clockAt: Date.now() }
      }
    }
  },

  async playMove(gameId, point) {
    await wait(150)
    const entry = find(gameId)
    if (entry.game.toMove !== entry.game.myColor) return { ok: false, error: 'not-your-turn' }
    const error = play(entry, point)
    return error ? { ok: false, error } : { ok: true }
  },

  async pass(gameId) {
    doPass(find(gameId))
  },

  async resign(gameId) {
    update(find(gameId), { phase: 'finished' })
  },

  async requestUndo(gameId) {
    const entry = find(gameId)
    clearTimeout(entry.reply)
    await opponentAnswers(entry)
    // Возврат к позиции до своего последнего хода.
    let target: GameState | undefined
    do target = entry.history.pop()
    while (target && target.toMove !== target.myColor)
    if (!target) {
      scheduleReply(entry)
      return 'declined'
    }
    entry.passes = 0
    const { stones, toMove, moveNumber, lastMove, captures, canUndo } = target
    update(entry, { stones, toMove, moveNumber, lastMove, captures, canUndo })
    return 'accepted'
  },

  async requestPause(gameId) {
    const entry = find(gameId)
    await opponentAnswers(entry)
    if (entry.game.phase !== 'active') return 'declined'
    update(entry, { phase: 'paused' })
    return 'accepted'
  },

  async resume(gameId) {
    update(find(gameId), { phase: 'active' })
  },
}
