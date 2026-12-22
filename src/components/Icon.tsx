import type { CSSProperties } from 'react'

const files = import.meta.glob<string>('../assets/icons/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
})

/** Размер глифа из Figma в px: файлы лежат без изменений, цвет даёт currentColor. */
const glyphs = {
  user: [12.67, 18],
  notification: [19.78, 22],
  menu: [22.5, 17.5],
  'chevron-right': [18, 18],
  grid: [15.5, 15.5],
  clock: [15.5, 15.5],
  back: [9, 7.86],
  bot: [28, 28],
  friends: [24, 24],
  // Файлов ещё нет: место под иконку держим, саму иконку не подменяем похожей.
  undo: [20, 20],
  pass: [20, 20],
  more: [20, 20],
} as const

export type IconName = keyof typeof glyphs

interface Props {
  name: IconName
  scale?: number
  className?: string
}

export function Icon({ name, scale = 1, className = '' }: Props) {
  const [width, height] = glyphs[name]
  const url = files[`../assets/icons/${name}.svg`]
  const style: CSSProperties = { width: width * scale, height: height * scale }
  if (url) {
    style.mask = `url("${url}") center / 100% 100% no-repeat`
    style.backgroundColor = 'currentColor'
  }
  return <span aria-hidden className={`inline-block shrink-0 ${className}`} style={style} />
}
