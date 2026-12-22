import { useEffect, useRef, type ReactNode } from 'react'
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
  bottom: 'mx-auto mt-auto mb-0 w-full max-w-[430px] rounded-t-3xl',
  right: 'my-0 mr-[max(0px,calc((100vw-430px)/2))] ml-auto h-dvh w-[312px] rounded-l-2xl',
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
      className={`max-h-dvh bg-bg text-ink backdrop:bg-overlay/35 ${placements[placement]}`}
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

export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal label={label} placement="bottom" onClose={onClose}>
      <div className="flex h-9 justify-center pt-4">
        <span className="h-1 w-8 rounded-full bg-ink-secondary" />
      </div>
      <div className="flex flex-col px-6 pb-6">{children}</div>
    </Modal>
  )
}
