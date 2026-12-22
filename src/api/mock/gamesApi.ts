import type { Connection, GameResult, GamesApi, GameState, Player, Point, RecordFrame } from '../types'
import { demoGames, endgameFrames, newGame } from './games'
import { getCurrentUser } from './peopleApi'
import { applyMove, countScore, opposite, toggleGroup } from './rules'
import { demo, respond, wait } from './util'

interface Entry {
  game: GameState
  history: GameState[]
  frames: RecordFrame[]
  passes: number
  listeners: Set<(game: GameState | null) => void>
  reply?: ReturnType<typeof setTimeout>
}

const REPLY_DELAY = 1500
const entries = new Map<string, Entry>()

const toFrame = ({ stones, lastMove, captures }: GameState): RecordFrame => ({ stones, lastMove, captures })

function addGame(game: GameState, frames = [toFrame(game)]) {
  entries.set(game.id, { game, history: [], frames, passes: 0, listeners: new Set() })
  return { gameId: game.id }
}

for (const game of demoGames) {
  addGame(game, game.id === 'won' || game.id === 'scoring' ? endgameFrames() : undefined)
}

let created = 0
export const createGame = (...args: Parameters<typeof newGame> extends [string, ...infer Rest] ? Rest : never) =>
  addGame(newGame(`game-${++created}`, ...args))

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
  const { game } = entry
  entry.history.push(game)
  entry.frames.push(toFrame({ ...game, ...patch }))
  update(entry, {
    toMove: opposite(game.toMove),
    moveNumber: game.moveNumber + 1,
    canUndo: entry.history.some((past) => past.toMove === game.myColor),
    opponentPassed: false,
    lastMoveAgo: 'Только что',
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
  const { game } = entry
  entry.passes += 1
  if (entry.passes < 2) {
    advance(entry, { lastMove: null, opponentPassed: game.toMove !== game.myColor })
    return
  }
  advance(entry, {
    lastMove: null,
    phase: 'scoring',
    scoring: {
      dead: [],
      ...countScore(game.stones, [], game.size, game.komi),
      myConfirmed: false,
      opponent: 'waiting',
    },
  })
}

function finish(entry: Entry, result: Pick<GameResult, 'winner' | 'reason' | 'margin'>) {
  update(entry, { phase: 'finished', result: { ...result, date: 'Сегодня', rematchOffered: false } })
}

/** Соперник отвечает случайным допустимым ходом, а на пас — пасом. */
function scheduleReply(entry: Entry) {
  clearTimeout(entry.reply)
  const { game } = entry
  if (game.phase !== 'active' || game.toMove === game.myColor || entry.listeners.size === 0) return
  if (game.connection !== 'online') return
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

function undo(entry: Entry) {
  let target: GameState | undefined
  do {
    target = entry.history.pop()
    if (target) entry.frames.pop()
  } while (target && target.toMove !== target.myColor)
  if (!target) return false
  entry.passes = 0
  const { stones, toMove, moveNumber, lastMove, captures, canUndo, opponentPassed } = target
  update(entry, { stones, toMove, moveNumber, lastMove, captures, canUndo, opponentPassed })
  return true
}

/** Состояния, которые в жизни приходят от соперника или из-за сети. */
function demoPatch(game: GameState): Partial<GameState> {
  const connections: Record<string, Connection> = {
    lost: 'lost',
    check: 'move-unknown',
    sync: 'syncing',
    rejected: 'move-rejected',
    'opponent-lost': 'opponent-lost',
  }
  const name = demo() ?? ''
  if (connections[name]) return { connection: connections[name] }
  if (name === 'undo' || name === 'pause') return { incoming: name }
  if (name === 'passed') return { opponentPassed: true, lastMove: null }
  if (name === 'changed' && game.scoring) return { scoring: { ...game.scoring, opponent: 'changed' } }
  if (name === 'rematch' && game.result) return { result: { ...game.result, rematchOffered: true } }
  if (name === 'resigned') {
    return { phase: 'finished', result: { winner: 'white', reason: 'resign', margin: null, date: 'Сегодня', rematchOffered: false } }
  }
  if (name === 'timeout') {
    return { phase: 'finished', result: { winner: 'white', reason: 'timeout', margin: null, date: 'Сегодня', rematchOffered: false } }
  }
  return {}
}

function rematch({ game }: Entry) {
  const swapped = { black: game.players.white, white: game.players.black }
  return createGame(game.size, swapped, opposite(game.myColor), game.minutes, 0)
}

export const games: GamesApi = {
  async getAll() {
    const all = await respond([...entries.values()].map((entry) => entry.game))
    if (demo() === 'empty') return { current: [], finished: [] }
    return {
      current: all.filter((game) => game.phase !== 'finished'),
      finished: all.filter((game) => game.phase === 'finished'),
    }
  },

  async createWithBot(settings, level) {
    await respond(null)
    await wait(600)
    const { handicap } = settings
    const random = Math.random() < 0.5 ? 'black' : 'white'
    const myColor = handicap
      ? handicap.to === 'me' ? 'black' : 'white'
      : settings.color === 'random' ? random : settings.color
    const me: Player = { name: getCurrentUser()?.name ?? 'Вы', avatar: getCurrentUser()?.avatar, kind: 'human' }
    const bot: Player = { name: `Бот · ${level}`, kind: 'bot' }
    const players = myColor === 'black' ? { black: me, white: bot } : { black: bot, white: me }
    return createGame(settings.size, players, myColor, settings.minutes, handicap?.stones ?? 0)
  },

  subscribe(gameId, onChange) {
    const entry = entries.get(gameId)
    if (!entry) {
      onChange(null)
      return () => {}
    }
    if (entry.listeners.size === 0) {
      const patch = demoPatch(entry.game)
      if (patch.opponentPassed) entry.passes = 1
      entry.game = { ...entry.game, clockAt: Date.now(), ...patch }
    }
    entry.listeners.add(onChange)
    onChange(entry.game)
    scheduleReply(entry)
    return () => {
      entry.listeners.delete(onChange)
      if (entry.listeners.size > 0) return
      clearTimeout(entry.reply)
      entry.game = { ...entry.game, clock: clockNow(entry.game), clockAt: Date.now() }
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
    const entry = find(gameId)
    finish(entry, { winner: opposite(entry.game.myColor), reason: 'resign', margin: null })
  },

  async requestUndo(gameId) {
    const entry = find(gameId)
    clearTimeout(entry.reply)
    await opponentAnswers(entry)
    if (undo(entry)) return 'accepted'
    scheduleReply(entry)
    return 'declined'
  },

  async requestPause(gameId) {
    const entry = find(gameId)
    await opponentAnswers(entry)
    if (entry.game.phase !== 'active') return 'declined'
    update(entry, { phase: 'paused' })
    return 'accepted'
  },

  async answerRequest(gameId, accept) {
    const entry = find(gameId)
    const { incoming } = entry.game
    update(entry, { incoming: null, ...(accept && incoming === 'pause' ? { phase: 'paused' as const } : {}) })
    if (accept && incoming === 'undo') undo(entry)
  },

  async resume(gameId) {
    update(find(gameId), { phase: 'active' })
  },

  async reconnect(gameId) {
    const entry = find(gameId)
    if (entry.game.connection !== 'move-rejected' && entry.game.connection !== 'opponent-lost') {
      update(entry, { connection: 'syncing' })
      await wait(1200)
    }
    update(entry, { connection: 'online' })
  },

  async toggleDead(gameId, point) {
    const entry = find(gameId)
    const { stones, size, komi, scoring } = entry.game
    if (!scoring || scoring.myConfirmed) return
    const dead = toggleGroup(stones, scoring.dead, point.y * size + point.x, size)
    update(entry, { scoring: { ...scoring, dead, ...countScore(stones, dead, size, komi), opponent: 'waiting' } })
  },

  async confirmScore(gameId) {
    const entry = find(gameId)
    const { scoring } = entry.game
    if (!scoring) return
    update(entry, { scoring: { ...scoring, myConfirmed: true, opponent: 'waiting' } })
    await wait(2000)
    if (entry.game.phase !== 'scoring') return
    if (demo() === 'disagree') {
      update(entry, { scoring: { ...scoring, myConfirmed: false, opponent: 'disagreed' } })
      return
    }
    const margin = scoring.score.black.total - scoring.score.white.total
    finish(entry, { winner: margin > 0 ? 'black' : 'white', reason: 'score', margin: Math.abs(margin) })
  },

  async returnToGame(gameId) {
    const entry = find(gameId)
    entry.passes = 0
    update(entry, { phase: 'active', scoring: null, opponentPassed: false })
  },

  async requestRematch(gameId) {
    await wait(2000)
    return demo() === 'declined' ? null : rematch(find(gameId))
  },

  async answerRematch(gameId, accept) {
    const entry = find(gameId)
    if (accept) return rematch(entry)
    update(entry, { result: { ...entry.game.result!, rematchOffered: false } })
    return null
  },

  async getRecord(gameId) {
    const entry = await respond(entries.get(gameId))
    return entry ? { game: entry.game, frames: entry.frames } : null
  },
}
