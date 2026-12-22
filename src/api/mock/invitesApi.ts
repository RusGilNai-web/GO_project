import type { Invite, InvitesApi, User } from '../types'
import { createGame } from './gamesApi'
import { findPerson, getCurrentUser } from './peopleApi'
import { demo, respond } from './util'

const LIFETIME = 3 * 60_000
/** В заглушке соперник принимает приглашение сам. */
const JOIN_DELAY = 15_000

const invitesById = new Map<string, Invite>()
const listeners = new Map<string, Set<(invite: Invite | null) => void>>()
let created = 0

const darya: User = { id: 20496, name: 'Дарья', avatar: 'crane' }

function add(id: string, patch: Partial<Invite> = {}) {
  invitesById.set(id, {
    id,
    settings: { size: 9, color: 'random', minutes: null, handicap: null },
    komi: 6.5,
    from: null,
    to: null,
    expiresAt: Date.now() + LIFETIME,
    status: 'pending',
    isMine: false,
    gameId: null,
    ...patch,
  })
}

add('link')
add('darya', { from: darya })
add('mine', { isMine: true })
add('taken', { status: 'taken' })
add('cancelled', { status: 'cancelled' })

function update(id: string, patch: Partial<Invite>) {
  const invite = { ...invitesById.get(id)!, ...patch }
  invitesById.set(id, invite)
  for (const listener of listeners.get(id) ?? []) listener(invite)
}

function start({ settings, from, to, isMine }: Invite) {
  const me = { name: getCurrentUser()?.name ?? 'Гость', avatar: getCurrentUser()?.avatar, kind: 'human' as const }
  const other = from ?? to
  const opponent = { name: (isMine ? to?.name : other?.name) ?? 'Гость', avatar: other?.avatar, kind: 'human' as const }
  const { handicap, color } = settings
  const creatorColor = handicap
    ? handicap.to === 'me' ? 'black' : 'white'
    : color === 'random' ? (Math.random() < 0.5 ? 'black' : 'white') : color
  const myColor = isMine === (creatorColor === 'black') ? 'black' : 'white'
  const players = myColor === 'black' ? { black: me, white: opponent } : { black: opponent, white: me }
  return createGame(settings.size, players, myColor, settings.minutes, handicap?.stones ?? 0)
}

export const invites: InvitesApi = {
  async create(settings, friendId) {
    await respond(null)
    const inviteId = `invite-${++created}`
    add(inviteId, { settings, from: getCurrentUser(), to: friendId ? (findPerson(friendId) ?? null) : null, isMine: true })
    setTimeout(() => {
      const invite = invitesById.get(inviteId)!
      if (invite.status === 'pending') update(inviteId, { status: 'accepted', ...start(invite) })
    }, JOIN_DELAY)
    return { inviteId }
  },
  subscribe(inviteId, onChange) {
    const group = listeners.get(inviteId) ?? new Set()
    listeners.set(inviteId, group.add(onChange))
    const invite = invitesById.get(inviteId) ?? null
    onChange(invite)
    const timer = setTimeout(() => {
      if (invitesById.get(inviteId)?.status === 'pending') update(inviteId, { status: 'expired' })
    }, (invite?.expiresAt ?? 0) - Date.now())
    return () => {
      clearTimeout(timer)
      group.delete(onChange)
    }
  },
  async cancel(inviteId) {
    await respond(null)
    update(inviteId, { status: 'cancelled' })
  },
  async join(inviteId) {
    await respond(null)
    const invite = invitesById.get(inviteId)
    if (invite?.status === 'taken') return { ok: false, error: 'taken' }
    if (invite?.status !== 'pending') return { ok: false, error: 'unavailable' }
    const { gameId } = start(invite)
    update(inviteId, { status: 'accepted', gameId })
    return { ok: true, gameId }
  },
  async getIncoming() {
    return demo() === 'invite' ? (invitesById.get('darya') ?? null) : null
  },
}
