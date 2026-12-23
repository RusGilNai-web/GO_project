import { useEffect } from 'react'

/**
 * Высота экранной клавиатуры в CSS-переменной --keyboard: нижние панели и шторки поднимаются
 * вслед за ней. data-keyboard на html прячет сцену входа, чтобы поля остались видны.
 */
export function useKeyboardInset() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const root = document.documentElement
    const update = () => {
      // При увеличении страницы щипком высота тоже меньше, но это не клавиатура.
      const hidden = viewport.scale > 1.01 ? 0 : window.innerHeight - viewport.height - viewport.offsetTop
      const open = hidden > 120
      root.style.setProperty('--keyboard', open ? `${Math.round(hidden)}px` : '0px')
      root.toggleAttribute('data-keyboard', open)
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [])
}
