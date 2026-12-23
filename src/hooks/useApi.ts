import { useEffect, useState, useSyncExternalStore } from 'react'
import { api } from '../api'
import type { GameState, Invite } from '../api/types'

export const useUser = () => useSyncExternalStore(api.session.subscribe, api.session.getUser)

/** Последнее состояние партий: соседний экран той же партии рисует доску с первого кадра. */
const lastGames = new Map<string, GameState | null>()

/** undefined — ещё загружается, null — не найдено. */
export function useGame(gameId: string) {
  const [game, setGame] = useState(() => lastGames.get(gameId))
  useEffect(
    () =>
      api.games.subscribe(gameId, (next) => {
        lastGames.set(gameId, next)
        setGame(next)
      }),
    [gameId],
  )
  return game
}

export function useInvite(inviteId: string) {
  const [invite, setInvite] = useState<Invite | null>()
  useEffect(() => api.invites.subscribe(inviteId, setInvite), [inviteId])
  return invite
}
