import { useEffect, useState, useSyncExternalStore } from 'react'
import { api } from '../api'
import type { GameState, Invite } from '../api/types'

export const useUser = () => useSyncExternalStore(api.session.subscribe, api.session.getUser)

/** undefined — ещё загружается, null — не найдено. */
export function useGame(gameId: string) {
  const [game, setGame] = useState<GameState | null>()
  useEffect(() => api.games.subscribe(gameId, setGame), [gameId])
  return game
}

export function useInvite(inviteId: string) {
  const [invite, setInvite] = useState<Invite | null>()
  useEffect(() => api.invites.subscribe(inviteId, setInvite), [inviteId])
  return invite
}
