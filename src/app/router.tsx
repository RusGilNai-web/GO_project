import { createBrowserRouter, Outlet, ScrollRestoration } from 'react-router'
import { AuthLayout } from '../features/auth/AuthLayout'
import { useKeyboardInset } from '../hooks/useKeyboardInset'
import { ConfirmEmailPage, LoginPage, NicknamePage, RegisterPage } from '../pages/AuthPages'
import { BotSetupPage } from '../pages/BotSetupPage'
import { FriendSetupPage } from '../pages/FriendSetupPage'
import { FriendsPage } from '../pages/FriendsPage'
import { GamesPage } from '../pages/GamesPage'
import { HomePage } from '../pages/HomePage'
import { InvitePage } from '../pages/InvitePage'
import { InviteWaitingPage } from '../pages/InviteWaitingPage'
import { MatchPage } from '../pages/MatchPage'
import { NotificationsPage } from '../pages/NotificationsPage'
import { PickFriendPage, PlayFriendPage } from '../pages/PlayFriendPage'
import { ProfileEditPage } from '../pages/ProfileEditPage'
import { PlayerPage, ProfilePage } from '../pages/ProfilePages'
import { RecordPage } from '../pages/RecordPage'
import { ResultPage } from '../pages/ResultPage'
import { RulesPage } from '../pages/RulesPage'
import { ScoringPage } from '../pages/ScoringPage'
import { SettingsPage } from '../pages/SettingsPage'
import { SystemState } from '../pages/SystemState'
import { addNavigationMotion } from './navigationMotion'

function Root() {
  useKeyboardInset()
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  )
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <SystemState kind="error" onRetry={() => location.reload()} />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/rules', element: <RulesPage /> },
      { path: '/play/bot', element: <BotSetupPage /> },
      { path: '/play/friend', element: <PlayFriendPage /> },
      { path: '/play/friend/all', element: <PickFriendPage /> },
      { path: '/play/friend/setup', element: <FriendSetupPage /> },
      { path: '/invites/:inviteId', element: <InvitePage /> },
      { path: '/invites/:inviteId/waiting', element: <InviteWaitingPage /> },
      { path: '/games/:gameId', element: <MatchPage /> },
      { path: '/games/:gameId/scoring', element: <ScoringPage /> },
      { path: '/games/:gameId/result', element: <ResultPage /> },
      { path: '/history', element: <GamesPage /> },
      { path: '/history/:gameId', element: <RecordPage /> },
      { path: '/friends', element: <FriendsPage /> },
      { path: '/players/:playerId', element: <PlayerPage /> },
      { path: '/profile', element: <ProfilePage /> },
      { path: '/profile/edit', element: <ProfileEditPage /> },
      { path: '/notifications', element: <NotificationsPage /> },
      { path: '/settings', element: <SettingsPage /> },
      {
        element: <AuthLayout />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
          { path: '/register/confirm', element: <ConfirmEmailPage /> },
          { path: '/register/nickname', element: <NicknamePage /> },
        ],
      },
      { path: '*', element: <SystemState kind="not-found" /> },
    ],
  },
], {
  // На GitHub Pages сайт лежит в папке с именем репозитория, локально — в корне.
  basename: import.meta.env.BASE_URL,
})

addNavigationMotion(router)
