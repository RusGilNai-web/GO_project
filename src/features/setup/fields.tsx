import { useState, type ReactNode } from 'react'
import type { GameSettings } from '../../api/types'
import { Button } from '../../components/Button'
import { ChoiceGroup, RadioList, Selector } from '../../components/Choice'
import { Collapse } from '../../components/Collapse'
import { Icon } from '../../components/Icon'
import { MessageDialog, Sheet } from '../../components/Modal'
import { StoneMark } from '../../components/StoneMark'
import { formatHandicap, formatTime, plural } from '../../format'

interface FieldProps {
  settings: GameSettings
  onChange: (patch: Partial<GameSettings>) => void
}

export function Field({ title, strong, icon, children }: { title: string; strong?: boolean; icon?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className={`flex items-center gap-1 ${strong ? 'type-section' : 'type-action'}`}>
        {icon && <span className="flex size-6 items-center justify-center">{icon}</span>}
        {title}
      </h2>
      {children}
    </section>
  )
}

export function SizeField({ settings, onChange, icon }: FieldProps & { icon?: ReactNode }) {
  const options = ([9, 13, 19] as const).map((size) => ({ value: size, label: <span className="font-medium">{size}×{size}</span> }))
  return (
    <Field title="Размер доски" strong icon={icon}>
      <ChoiceGroup label="Размер доски" options={options} value={settings.size} onChange={(size) => onChange({ size })} />
    </Field>
  )
}

function HandicapNote({ handicap }: { handicap: GameSettings['handicap'] }) {
  return (
    <div className="-mt-3">
      <Collapse open={Boolean(handicap)}>
        <p className="type-caption flex items-center gap-1 pt-2 text-info">
          <Icon name="exclamation-circle" size={18.7} className="-mx-px" />
          {handicap?.to === 'opponent' ? 'Вы играете белыми, так как фора у соперника' : 'Вы играете чёрными, так как получаете фору'}
        </p>
      </Collapse>
    </div>
  )
}

const colors = [
  { value: 'random', label: 'Случайно' },
  { value: 'black', label: <><StoneMark color="black" className="size-4" />Чёрные</> },
  { value: 'white', label: <><StoneMark color="white" className="size-4" />Белые</> },
] as const

/** Получатель форы всегда играет чёрными, поэтому с форой цвет выбрать нельзя. */
export function ColorField({ settings, onChange }: FieldProps) {
  const { handicap, color } = settings
  return (
    <Field title="Ваш цвет">
      <ChoiceGroup
        label="Ваш цвет"
        options={[...colors]}
        value={handicap ? (handicap.to === 'me' ? 'black' : 'white') : color}
        disabled={Boolean(handicap)}
        onChange={(value) => onChange({ color: value })}
      />
      <HandicapNote handicap={handicap} />
    </Field>
  )
}

export function TimeField({ settings, onChange }: FieldProps) {
  const options = [null, 5, 10, 20].map((minutes) => ({ value: minutes, label: formatTime(minutes) }))
  return (
    <Field title="Время">
      <ChoiceGroup label="Время" options={options} value={settings.minutes} onChange={(minutes) => onChange({ minutes })} className="grid-cols-2" />
    </Field>
  )
}

export function HandicapField({ settings, onChange }: FieldProps) {
  const [open, setOpen] = useState(false)
  const { handicap } = settings
  const [to, setTo] = useState(handicap?.to ?? 'me')
  const options = [0, 2, 3, 4].map((stones) => ({
    value: stones,
    label: stones ? `${stones} ${plural(stones, 'камень', 'камня', 'камней')}` : 'Без форы',
  }))

  return (
    <Field title="Фора">
      <Selector label="Фора" value={formatHandicap(handicap)} onClick={() => setOpen(true)} />
      {open && (
        <Sheet label="Фора" onClose={() => setOpen(false)}>
          <h2 className="type-section flex items-center gap-1.5">
            <Icon name="scale" size={21.3} stroke={2} />
            Фора
          </h2>
          <div className="mt-6 flex flex-col gap-3">
            <h3 className="type-small-strong">Кому фора</h3>
            <ChoiceGroup
              label="Кому фора"
              className="grid-cols-2"
              options={[{ value: 'me', label: 'Мне' }, { value: 'opponent', label: 'Сопернику' }]}
              value={to}
              onChange={(next) => {
                setTo(next)
                if (handicap) onChange({ handicap: { ...handicap, to: next } })
              }}
            />
            <HandicapNote handicap={handicap} />
          </div>
          <div className="mt-6">
            <RadioList
              label="Количество камней"
              options={options}
              value={handicap?.stones ?? 0}
              onChange={(stones) => onChange({ handicap: stones ? { stones, to } : null })}
            />
          </div>
        </Sheet>
      )}
    </Field>
  )
}

/** Подпись под главной кнопкой. Нажатие объясняет, что такое коми. */
export function KomiNote() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="type-caption -my-3.5 flex h-11 cursor-pointer items-center gap-1 self-center px-4 text-ink-secondary active:text-ink"
      >
        <Icon name="question" size={19} />
        Коми: 6,5 очка
      </button>
      {open && (
        <MessageDialog
          title="Что такое коми?"
          text="Чёрные ходят первыми, и это даёт им преимущество. Чтобы уравнять шансы, белые получают 6,5 очка при подсчёте. Из-за половины очка ничьей не бывает"
          onClose={() => setOpen(false)}
        >
          <Button onClick={() => setOpen(false)}>Понятно</Button>
        </MessageDialog>
      )}
    </>
  )
}
