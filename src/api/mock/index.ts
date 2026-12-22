import type { Api } from '../types'
import { games } from './gamesApi'
import { invites } from './invitesApi'
import { notifications, players, session } from './peopleApi'

export const mockApi: Api = { games, session, players, invites, notifications }
