import { useState } from 'react'

const STORAGE_KEY = 'tihiy-hod:preferences'
const defaults = { sound: true, vibration: false, notifications: false }
type Preferences = typeof defaults

/** Настройки хранятся в этом браузере, а не в аккаунте. */
export function getPreferences(): Preferences {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') }
  } catch {
    return defaults
  }
}

export function usePreferences() {
  const [preferences, setPreferences] = useState(getPreferences)
  function change(patch: Partial<Preferences>) {
    const next = { ...preferences, ...patch }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    setPreferences(next)
  }
  return [preferences, change] as const
}
