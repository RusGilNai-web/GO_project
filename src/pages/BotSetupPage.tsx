import { useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api'
import { Button } from '../components/Button'
import { Collapse } from '../components/Collapse'
import { RadioList, Selector } from '../components/Choice'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Modal'
import { Page } from '../components/Page'
import { ColorField, Field, HandicapField, KomiNote, SizeField, TimeField } from '../features/setup/fields'
import { useGameSettings } from '../features/setup/settings'
import { formatColor, formatHandicap, formatTime } from '../format'
import { useBack } from '../hooks/useBack'

const levels = [
  { title: 'Новичок', items: ['20 кю', '17 кю', '14 кю', '11 кю'] },
  { title: 'Любитель', items: ['8 кю', '5 кю', '2 кю'] },
  { title: 'Продвинутый', items: ['1 дан', '2 дан', '3 дан', '4 дан', '5 дан'] },
]
let rememberedLevel = '8 кю'

export function BotSetupPage() {
  const back = useBack()
  const navigate = useNavigate()
  const [settings, change] = useGameSettings('bot')
  const [level, setLevel] = useState(rememberedLevel)
  const [levelsOpen, setLevelsOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [status, setStatus] = useState<'idle' | 'starting' | 'failed'>('idle')

  async function start() {
    setStatus('starting')
    try {
      const { gameId } = await api.games.createWithBot(settings, level)
      navigate(`/games/${gameId}`, { replace: true })
    } catch {
      setStatus('failed')
    }
  }

  const { color, minutes, handicap } = settings
  const colorText = handicap ? (handicap.to === 'me' ? 'Чёрные' : 'Белые') : color === 'random' ? 'Случайный цвет' : formatColor(color)

  return (
    <Page
      title="Настройки партии"
      onBack={back}
      className="gap-6"
      bottom={
        <>
          {status === 'failed' ? (
            <div role="alert" className="flex flex-col gap-3 text-center">
              <div>
                <p className="type-section">Не удалось начать партию</p>
                <p className="type-small text-ink-secondary">Настройки сохранены</p>
              </div>
              <Button variant="secondary" onClick={start}>Повторить</Button>
            </div>
          ) : (
            <Button icon={<Icon name="play" size={25.6} stroke={2} />} loading={status === 'starting' && 'Готовим партию…'} onClick={start}>
              Начать партию
            </Button>
          )}
          <KomiNote />
        </>
      }
    >
      <Field title="Сложность бота" strong icon={<Icon name="bot" size={27.4} stroke={2} />}>
        <Selector label="Сложность бота" strong value={level} onClick={() => setLevelsOpen(true)} />
      </Field>
      <SizeField settings={settings} onChange={change} icon={<Icon name="grid" size={24.9} stroke={2} />} />
      <section className="flex flex-col border-t border-line-subtle pt-6">
        <div>
          <h2>
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="type-section -my-2.5 flex h-11 w-full cursor-pointer items-center gap-2">
              <Icon name="filter" size={21.3} stroke={2} />
              Дополнительные параметры
              <Icon name="chevron-right" size={24} stroke={2} className={`ml-auto transition-transform duration-220 ease-in-out ${expanded ? '-rotate-90' : 'rotate-90'}`} />
            </button>
          </h2>
          <Collapse open={!expanded}>
            <p className="type-caption pt-2 text-ink-secondary">
              {colorText} · {formatTime(minutes)} · {formatHandicap(handicap, ' ')}
            </p>
          </Collapse>
        </div>
        <Collapse open={expanded} className="flex flex-col gap-6 *:first:pt-6">
          <ColorField settings={settings} onChange={change} />
          <TimeField settings={settings} onChange={change} />
          <HandicapField settings={settings} onChange={change} />
        </Collapse>
      </section>

      {levelsOpen && (
        <Sheet label="Сложность бота" onClose={() => setLevelsOpen(false)}>
          <h2 className="type-section flex items-center gap-1.5">
            <Icon name="bot" size={27} stroke={2} />
            Сложность бота
          </h2>
          <div className="mt-6 flex flex-col divide-y divide-line-subtle">
            {levels.map(({ title, items }) => (
              <div key={title} className="pt-4 pb-1 first:pt-0 last:pb-0">
                <RadioList
                  label={title}
                  options={items.map((item) => ({ value: item, label: item }))}
                  value={level}
                  onChange={(next) => {
                    rememberedLevel = next
                    setLevel(next)
                    setLevelsOpen(false)
                  }}
                />
              </div>
            ))}
          </div>
        </Sheet>
      )}
    </Page>
  )
}
