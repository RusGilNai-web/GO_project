import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  label: string
  /** Без onClose окно нельзя закрыть клавишей Esc и тапом мимо. */
  onClose?: () => void
  placement?: 'center' | 'bottom'
  children: ReactNode
}

/** Нативный dialog сам удерживает фокус внутри и возвращает его после закрытия. */
export function Modal({ label, onClose, placement = 'center', children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={label}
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
      className={`bg-bg text-ink backdrop:bg-overlay/35 ${
        placement === 'center'
          ? 'm-auto w-[327px] rounded-2xl'
          : 'mx-auto mt-auto mb-0 w-full max-w-[430px] rounded-t-2xl'
      }`}
    >
      {children}
    </dialog>
  )
}

interface MessageDialogProps {
  title: string
  text?: string
  onClose?: () => void
  children: ReactNode
}

export function MessageDialog({ title, text, onClose, children }: MessageDialogProps) {
  return (
    <Modal label={title} onClose={onClose}>
      <div className="flex flex-col gap-6 p-6">
        <div className="flex flex-col gap-1 text-center">
          <h2 className="type-compact">{title}</h2>
          {text && <p className="type-small text-ink-secondary">{text}</p>}
        </div>
        <div className="flex flex-col gap-3">{children}</div>
      </div>
    </Modal>
  )
}
