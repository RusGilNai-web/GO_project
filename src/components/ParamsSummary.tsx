import type { Invite } from '../api/types'
import { formatColor, formatHandicap, formatPoints, formatTime } from '../format'

/** Условия партии. Получателю приглашения цвет и фора показываются с его стороны. */
export function ParamsSummary({ invite }: { invite: Invite }) {
  const { size, color, minutes, handicap } = invite.settings
  const flip = !invite.isMine
  const myColor = !flip || color === 'random' ? color : color === 'black' ? 'white' : 'black'
  const myHandicap = handicap && flip ? { ...handicap, to: handicap.to === 'me' ? 'opponent' as const : 'me' as const } : handicap
  const rows = [
    ['Размер доски', `${size}×${size}`],
    ['Ваш цвет', formatColor(myHandicap ? (myHandicap.to === 'me' ? 'black' : 'white') : myColor)],
    ['Время', formatTime(minutes)],
    ['Фора', formatHandicap(myHandicap)],
    ['Коми', formatPoints(invite.komi)],
  ]
  return (
    <dl className="type-small flex w-full flex-col gap-3 rounded-lg border border-line-card bg-card p-4">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between">
          <dt className="text-ink-muted">{label}</dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
