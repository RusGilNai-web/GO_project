import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { isChangingScreen } from '../app/navigationMotion'
import { Spinner } from './Spinner'

interface Props {
  label: string
  /** Без onClose окно нельзя закрыть клавишей Esc и тапом мимо. */
  onClose?: () => void
  placement?: 'center' | 'bottom' | 'right'
  children: ReactNode
}

const placements = {
  center: 'm-auto w-[327px] rounded-2xl',
  bottom: 'mx-auto mt-auto mb-(--keyboard,0px) w-full max-w-[430px] rounded-t-3xl',
  right: 'my-0 mr-[max(0px,calc((100vw-430px)/2))] ml-auto h-dvh w-[312px] rounded-l-2xl',
}

let closedAt = -Infinity

/**
 * React уже убрал окно, но уход ещё нужно показать. Возвращаем тот же элемент на верхний слой
 * как popover: он не держит фокус, не принимает нажатия и удаляется после анимации.
 */
function playClosing(dialog: HTMLDialogElement) {
  if (dialog.isConnected || isChangingScreen()) return
  dialog.dataset.closing = ''
  delete dialog.dataset.replacing
  if (document.querySelector('dialog[open]')) dialog.dataset.replaced = ''
  dialog.setAttribute('aria-hidden', 'true')
  dialog.popover = 'manual'
  document.body.append(dialog)
  // Показ popover переводит фокус внутрь него, а он уже вернулся на кнопку, открывшую окно.
  const focused = document.activeElement
  dialog.showPopover()
  if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
  void Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished)).then(() => dialog.remove())
}

/** Нативный dialog сам удерживает фокус внутри и возвращает его после закрытия. */
export function Modal({ label, onClose, placement = 'center', children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const dialog = ref.current!
    // Предыдущее окно закрылось в этом же обновлении — меняем содержимое на том же фоне.
    if (performance.now() - closedAt < 50 && placement === 'center') dialog.dataset.replacing = ''
    dialog.showModal()
    return () => {
      dialog.close()
      closedAt = performance.now()
      queueMicrotask(() => playClosing(dialog))
    }
  }, [placement])

  return (
    <dialog
      ref={ref}
      aria-label={label}
      data-placement={placement}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        onClose?.()
      }}
      onCancel={(event) => {
        event.preventDefault()
        onClose?.()
      }}
      // Системная «Назад» на Android может закрыть dialog в обход cancel.
      onClose={(event) => {
        const dialog = event.currentTarget
        if (dialog.open) return
        if (onClose) onClose()
        else dialog.showModal()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
      className={`modal max-h-dvh bg-bg text-ink backdrop:bg-overlay/35 ${placements[placement]}`}
    >
      {children}
    </dialog>
  )
}

interface MessageDialogProps {
  title: string
  text?: string
  waiting?: boolean
  onClose?: () => void
  children: ReactNode
}

export function MessageDialog({ title, text, waiting, onClose, children }: MessageDialogProps) {
  return (
    <Modal label={title} onClose={onClose}>
      <div className="flex flex-col gap-6 p-6">
        {waiting && (
          <div className="flex justify-center">
            <Spinner size={32} />
          </div>
        )}
        <div className="flex flex-col gap-1 text-center">
          <h2 className="type-compact">{title}</h2>
          {text && <p className="type-small text-ink-secondary">{text}</p>}
        </div>
        <div className="flex flex-col gap-3">{children}</div>
      </div>
    </Modal>
  )
}

const CLOSE_DISTANCE = 72
const CLOSE_SPEED = 0.5

/** Полоска сверху: шторка идёт за пальцем, свайп вниз закрывает её без изменения выбора. */
function DragHandle({ onClose }: { onClose: () => void }) {
  const start = useRef<{ y: number; time: number } | null>(null)

  function move(event: PointerEvent<HTMLElement>, end = false) {
    if (!start.current) return
    const sheet = event.currentTarget.closest('dialog')!
    const distance = Math.max(0, event.clientY - start.current.y)
    if (!end) {
      sheet.style.transition = 'none'
      sheet.style.transform = `translateY(${distance}px)`
      return
    }
    const speed = distance / (event.timeStamp - start.current.time)
    start.current = null
    sheet.style.setProperty('--drag', `${distance}px`)
    if (distance > CLOSE_DISTANCE || (distance > 24 && speed > CLOSE_SPEED)) return onClose()
    sheet.style.transition = 'transform 160ms var(--ease-out)'
    sheet.style.transform = ''
  }

  return (
    <div
      aria-hidden
      className="flex h-9 cursor-grab touch-none justify-center pt-4"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        start.current = { y: event.clientY, time: event.timeStamp }
      }}
      onPointerMove={(event) => move(event)}
      onPointerUp={(event) => move(event, true)}
      onPointerCancel={(event) => move(event, true)}
    >
      <span className="h-1 w-8 rounded-full bg-ink-secondary" />
    </div>
  )
}

export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal label={label} placement="bottom" onClose={onClose}>
      <DragHandle onClose={onClose} />
      <div className="flex flex-col px-6 pb-6">{children}</div>
    </Modal>
  )
}
