import { useState } from 'react'
import type { GameSettings } from '../../api/types'

const defaults: GameSettings = { size: 9, color: 'random', minutes: null, handicap: null }

/** Последние выбранные условия живут, пока открыто приложение: возврат к настройкам их не сбрасывает. */
const remembered = { bot: defaults, friend: defaults }

export function useGameSettings(kind: keyof typeof remembered) {
  const [settings, setSettings] = useState(remembered[kind])
  function change(patch: Partial<GameSettings>) {
    remembered[kind] = { ...settings, ...patch }
    setSettings(remembered[kind])
  }
  return [settings, change] as const
}
