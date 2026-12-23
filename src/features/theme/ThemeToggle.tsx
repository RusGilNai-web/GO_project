import { useState } from 'react'
import { flushSync } from 'react-dom'
import { Icon } from '../../components/Icon'

const STORAGE_KEY = 'tihiy-hod:theme'
const pageColor = { light: '#fcf9f7', dark: '#26231f' }

const getTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

function applyTheme(theme: 'light' | 'dark') {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', pageColor[theme])
  localStorage.setItem(STORAGE_KEY, theme)
}

/** Пробная тёмная тема, её нет в макете. Как убрать — в README. */
export function ThemeToggle() {
  const [theme, setTheme] = useState(getTheme)

  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark'
    const change = () => {
      applyTheme(next)
      flushSync(() => setTheme(next))
    }
    if (!document.startViewTransition) return change()
    document.documentElement.dataset.nav = 'theme'
    document.startViewTransition(change)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
      className="flex size-11 cursor-pointer items-center justify-center max-[359px]:size-10"
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={26.7} stroke={2} />
    </button>
  )
}
