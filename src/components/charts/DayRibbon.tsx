import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import { fmtTime } from '@/lib/formatting/time'
import { useReveal, useWidth } from './motion'
import { placeLabels, textWidth } from './text'
import './charts.css'
import './day.css'

export type DayBooking = {
  readonly id: string
  readonly start: number
  readonly minutes: number
  readonly name: string
  readonly state: 'done' | 'now' | 'next' | 'later'
}

const HOUR = 3_600_000
const STATE_WORD = { done: 'Done', now: 'Now', next: 'Next', later: 'Later' } as const

/**
 * A working day as one ribbon of booked time, with a light standing at the present. Names go inside
 * their block when every one of them fits; otherwise the ribbon stays slim and they are listed under it.
 */
export function DayRibbon({
  label,
  bookings,
  now,
  onSelect,
  className,
}: {
  label: string
  bookings: readonly DayBooking[]
  now: number
  onSelect?: (id: string) => void
  className?: string
}) {
  const { ref, phase } = useReveal<HTMLDivElement>({ duration: 1000 })
  const width = useWidth(ref, 320)
  const sorted = [...bookings].sort((a, b) => a.start - b.start)
  const first = sorted[0]
  if (!first) return <p className="muted">Nothing booked</p>
  const open = Math.floor(first.start / HOUR) * HOUR
  const close = Math.ceil(Math.max(...sorted.map((item) => item.start + item.minutes * 60_000)) / HOUR) * HOUR
  const share = (at: number) => (at - open) / (close - open)
  // A name may wrap between its words, so the longest word decides whether a block can hold it.
  const roomy = sorted.every((item) => ((item.minutes * 60_000) / (close - open)) * width - 26 >= Math.max(...item.name.split(' ').map((part) => textWidth(part, 16, 700)), 42))
  const hours = Array.from({ length: Math.round((close - open) / HOUR) + 1 }, (_, index) => open + index * HOUR)
  const ticks = placeLabels(
    [hours[0], hours.at(-1), ...hours.slice(1, -1).filter((_, index) => index % 2 === 1), ...hours.slice(1, -1)].map((at) => ({ key: String(at), text: fmtTime(at as number), x: share(at as number) * width })),
    width,
    14,
    18,
  )
  const present = now >= open && now <= close
  const hoursOf = (item: DayBooking) => `${fmtTime(item.start)} to ${fmtTime(item.start + item.minutes * 60_000)}`
  const Block = onSelect ? 'button' : 'div'
  const action = (item: DayBooking) => (onSelect ? { type: 'button' as const, onClick: () => onSelect(item.id) } : {})
  return (
    <div className={clsx('chart day-ribbon', roomy && 'day-ribbon--roomy', className)} data-phase={phase} role="group" aria-label={label}>
      <div ref={ref} className="day-ribbon__bar">
        {sorted.map((item, index) => {
          const style = { left: `${share(item.start) * 100}%`, width: `${(item.minutes * 60_000 * 100) / (close - open)}%`, '--i': index } as CSSProperties
          return roomy ? (
            <Block key={item.id} className="day-ribbon__block" data-state={item.state} style={style} {...action(item)}>
              <strong>{item.name}</strong>
              <span className="num" aria-hidden="true">
                {fmtTime(item.start)}
              </span>
              <span className="visually-hidden">
                {hoursOf(item)}, {STATE_WORD[item.state].toLowerCase()}
              </span>
            </Block>
          ) : (
            <span key={item.id} className="day-ribbon__block" data-state={item.state} style={style} aria-hidden="true" />
          )
        })}
        {present ? <span className="day-ribbon__now" style={{ left: `${share(now) * 100}%` }} aria-hidden="true" /> : null}
      </div>
      <div className="day-ribbon__hours" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick.key} className="chart__date num" style={{ left: tick.left }}>
            {tick.text}
          </span>
        ))}
      </div>
      {roomy ? null : (
        <ul className="day-ribbon__list">
          {sorted.map((item) => (
            <li key={item.id}>
              <Block className="day-ribbon__row" data-state={item.state} {...action(item)}>
                <i aria-hidden="true" />
                <strong>{item.name}</strong>
                <span className="num">{hoursOf(item)}</span>
                <em>{STATE_WORD[item.state]}</em>
              </Block>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
