const files = import.meta.glob<string>('../assets/icons/*.svg', {
  eager: true,
  query: '?raw',
  import: 'default',
})

export type IconName =
  | 'add-friend' | 'arrow' | 'back' | 'bot' | 'calendar' | 'check' | 'chevron-right' | 'clock' | 'copy'
  | 'exclamation-circle' | 'eye' | 'eye-off' | 'filter' | 'friends' | 'grid' | 'home' | 'menu' | 'more'
  | 'notebook' | 'notification' | 'pass' | 'play' | 'qrcode' | 'question' | 'scale' | 'search' | 'settings'
  | 'moon' | 'share' | 'sun' | 'trophy' | 'undo' | 'user' | 'x'

interface Props {
  name: IconName
  /** Сторона квадрата в px. В Figma исходный размер 32, поля вокруг глифа входят в квадрат. */
  size?: number
  /** Толщина линии в px, если в макете она не масштабируется вместе с иконкой. */
  stroke?: number
  className?: string
}

/** Файлы выгружены из Figma без изменений. Исключение — sun и moon: их в макете нет. Цвет берётся из текста, размер и линия — из параметров. */
export function Icon({ name, size = 32, stroke, className = '' }: Props) {
  let svg = files[`../assets/icons/${name}.svg`]!.replace(/#1B1812|\bblack\b/g, 'currentColor').replace('width="32" height="32"', 'width="100%" height="100%"')
  if (stroke) svg = svg.replace(/stroke-width="[^"]*"/g, `stroke-width="${(stroke * 32) / size}"`)

  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 ${className}`}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
