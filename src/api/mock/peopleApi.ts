import type { AvatarId, NotificationsApi, PlayersApi, SessionApi, User } from '../types'
import { demo, respond } from './util'

const STORAGE_KEY = 'tihiy-hod:demo-user'

const person = (id: number, name: string, avatar: AvatarId = 'default'): User => ({ id, name, avatar })
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

let user: User | null = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
const listeners = new Set<() => void>()

function setUser(next: User | null) {
  user = next
  if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  else localStorage.removeItem(STORAGE_KEY)
  for (const listener of listeners) listener()
}

export const getCurrentUser = () => user

/** Любая почта и пароль подходят. Исключения для показа ошибок описаны в README. */
export const session: SessionApi = {
  getUser: () => user,
  subscribe(onChange) {
    listeners.add(onChange)
    return () => listeners.delete(onChange)
  },
  async login(_email, password) {
    await respond(null)
    if (password === 'wrongpass') return { ok: false, error: 'wrong-credentials' }
    setUser(person(20481, 'Александр'))
    return { ok: true }
  },
  async requestCode(email) {
    await respond(null)
    return same(email, 'taken@example.com') ? { ok: false, error: 'email-taken' } : { ok: true }
  },
  async resendCode() {
    await respond(null)
  },
  async confirmCode(_email, code) {
    await respond(null)
    if (code === '000000') return { ok: false, error: 'wrong-code' }
    if (code === '111111') return { ok: false, error: 'expired-code' }
    return { ok: true }
  },
  async setNickname(name) {
    await respond(null)
    if (same(name, 'Саша')) return { ok: false, error: 'name-taken' }
    setUser(person(20481, name))
    return { ok: true }
  },
  async updateProfile(changes) {
    await respond(null)
    if (same(changes.name, 'Саша')) return { ok: false, error: 'name-taken' }
    setUser({ ...user!, ...changes })
    return { ok: true }
  },
  async logout() {
    setUser(null)
  },
}

let friends = [
  person(20511, 'Михаил'),
  person(20512, 'Алина'),
  person(20513, 'Виктор'),
  person(20514, 'Ольга'),
  person(20515, 'Кирилл'),
  person(20537, 'Александра-Шишкина-Шмидт'),
]
let requests = [person(20496, 'Дарья', 'crane')]
const strangers = [person(20641, 'Ирина'), person(20520, 'Анна', 'persimmon')]
const sent = new Set<number>()

export const findPerson = (id: number) => [...friends, ...requests, ...strangers].find((one) => one.id === id)

export const players: PlayersApi = {
  async getFriends() {
    await respond(null)
    if (demo() === 'empty') return { friends: [], requests: [] }
    if (demo() === 'only-request') return { friends: [], requests }
    return { friends, requests }
  },
  async answerRequest(userId, accept) {
    await respond(null)
    const request = findPerson(userId)
    requests = requests.filter((one) => one.id !== userId)
    if (accept && request && !friends.includes(request)) friends = [...friends, request]
  },
  async sendRequest(userId) {
    await respond(null)
    if (userId === user?.id) return { ok: false, error: 'self' }
    if (friends.some((one) => one.id === userId)) return { ok: false, error: 'already-friend' }
    if (requests.some((one) => one.id === userId)) return { ok: false, error: 'incoming' }
    if (sent.has(userId)) return { ok: false, error: 'already-sent' }
    if (userId === 20901) return { ok: false, error: 'server' }
    if (!findPerson(userId)) return { ok: false, error: 'not-found' }
    sent.add(userId)
    return { ok: true }
  },
  async getProfile(userId) {
    const one = await respond(userId === user?.id ? user : findPerson(userId))
    if (!one) return null
    const isNew = one.id === 20537 || demo() === 'new'
    return {
      ...one,
      wins: isNew ? 0 : 80,
      losses: isNew ? 0 : 45,
      isFriend: friends.includes(one),
    }
  },
}

export const notifications: NotificationsApi = {
  async getAll() {
    await respond(null)
    if (demo() === 'empty' || !user) return []
    const request = requests[0]
    return [
      {
        id: 'invite', kind: 'invite', title: 'Дарья приглашает в партию', time: 'Только что',
        unread: true, avatar: 'crane', link: '/invites/darya', userId: null,
      },
      ...(request
        ? [{
            id: 'request', kind: 'friend-request' as const, title: `${request.name} хочет дружить`, time: '5 минут назад',
            unread: true, avatar: request.avatar, link: null, userId: request.id,
          }]
        : []),
      {
        id: 'move', kind: 'move', title: 'Ваш ход в партии с Александром', time: 'Сегодня, 14:15 · 19×19',
        unread: false, avatar: null, link: '/games/aleksandr', userId: null,
      },
      {
        id: 'expired', kind: 'info', title: 'Приглашение Ильи истекло', time: 'Вчера, 18:20',
        unread: false, avatar: 'bamboo', link: null, userId: null,
      },
    ]
  },
}
