import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import { painRamp } from '@/components/ui/pain'
import { fmtTime } from '@/lib/formatting/time'
import { daySpan, HOUR } from './day-span'
import { useReveal, useWidth } from './motion'
import { placeLabels, textWidth } from './text'
import './charts.css'
import './day.css'

export type DayBooking = {
  readonly id: string
  readonly start: number
  readonly minutes: number
  readonly name: string
  /** `past`: its time is over and no session was recorded. */
  readonly state: 'done' | 'past' | 'now' | 'next' | 'later'
  /** One line about the visit: "Lower back" or "First visit". With it the ribbon stands tall. */
  readonly detail?: string | undefined
  /** The latest pain score, shown as a number on its heat. */
  readonly pain?: number | undefined
}

const STATE_WORD = { done: 'Done', past: 'Not recorded', now: 'Now', next: 'Next', later: 'Later' } as const

/**
 * A working day as one ribbon of booked time, with a light standing at the present and every name inside its
 * block. Where the names do not fit (at least the first name), the day is a list that its hours carry instead.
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
  if (!sorted.length) return <p className="muted">Nothing booked</p>
  const [open, close] = daySpan(sorted, now)
  const share = (at: number) => (at - open) / (close - open)
  const room = (item: DayBooking) => ((item.minutes * 60_000) / (close - open)) * width - 30
  // A name may wrap between its words, so its longest word decides; a block too narrow for that shows the first word alone.
  const fits = (item: DayBooking, words: readonly string[]) => room(item) >= Math.max(...words.map((word) => textWidth(word, 17, 700)), 42)
  const shown = (item: DayBooking) => (fits(item, item.name.split(' ')) ? item.name : (item.name.split(' ')[0] ?? item.name))
  const roomy = sorted.every((item) => fits(item, item.name.split(' ').slice(0, 1)))
  const tall = roomy && sorted.some((item) => item.detail ?? item.pain !== undefined)
  // The line about the visit needs room for a word like "shoulder"; without it the score goes below the hour.
  const lines = sorted.every((item) => room(item) >= 76)
  const hours = Array.from({ length: Math.round((close - open) / HOUR) + 1 }, (_, index) => open + index * HOUR)
  const ticks = placeLabels(
    [hours[0], hours.at(-1), ...hours.slice(1, -1).filter((_, index) => index % 2 === 1), ...hours.slice(1, -1)].map((at) => ({ key: String(at), text: fmtTime(at as number), x: share(at as number) * width })),
    width,
    14,
    18,
  )
  const present = now >= open && now <= close
  const during = sorted.some((item) => now >= item.start && now < item.start + item.minutes * 60_000)
  const hoursOf = (item: DayBooking) => `${fmtTime(item.start)} to ${fmtTime(item.start + item.minutes * 60_000)}`
  const lasts = (item: DayBooking) => fmtTime(item.start + item.minutes * 60_000)
  const Block = onSelect ? 'button' : 'div'
  const action = (item: DayBooking) => (onSelect ? { type: 'button' as const, onClick: () => onSelect(item.id) } : {})
  const score = (item: DayBooking) =>
    item.pain === undefined ? null : (
      <span className="day__pain num" style={{ '--heat': painRamp(item.pain) } as CSSProperties}>
        <span aria-hidden="true">{item.pain}</span>
        <span className="visually-hidden">, {item.pain} out of 10</span>
      </span>
    )
  return (
    <div ref={ref} className={clsx('chart day', roomy && 'day--roomy', tall && 'day--tall', tall && !lines && 'day--narrow', className)} data-phase={phase} role="group" aria-label={label}>
      {roomy ? (
        <>
          <div className="day__ribbon">
            {sorted.map((item, index) => {
              const style = { left: `${share(item.start) * 100}%`, width: `${(item.minutes * 60_000 * 100) / (close - open)}%`, '--i': index } as CSSProperties
              const name = shown(item)
              return (
                <Block key={item.id} className="day__block" data-state={item.state} style={style} {...action(item)}>
                  <strong>
                    {name}
                    {name === item.name ? null : <span className="visually-hidden">{item.name.slice(name.length)}</span>}
                  </strong>
                  <span className="day__at num" aria-hidden="true">
                    {fmtTime(item.start)}
                  </span>
                  <span className="visually-hidden">
                    {hoursOf(item)}, {STATE_WORD[item.state].toLowerCase()}
                  </span>
                  {item.detail ? <span className={lines ? 'day__detail' : 'visually-hidden'}>{item.detail}</span> : null}
                  {score(item)}
                </Block>
              )
            })}
            {present ? <span className="day__now" data-over={during || undefined} style={{ left: `${share(now) * 100}%` }} aria-hidden="true" /> : null}
          </div>
          <div className="day__hours" aria-hidden="true">
            {ticks.map((tick) => (
              <span key={tick.key} className="chart__date num" style={{ left: tick.left }}>
                {tick.text}
              </span>
            ))}
          </div>
        </>
      ) : (
        <ul className="day__list">
          {sorted.map((item) => (
            <li key={item.id}>
              <Block className="day__row" data-state={item.state} {...action(item)}>
                <span className="day__time num" aria-hidden="true">
                  <b>{fmtTime(item.start)}</b>
                  {lasts(item)}
                </span>
                <span className="day__who">
                  <strong>{item.name}</strong>
                  <span className="visually-hidden">, {hoursOf(item)}</span>
                  {item.detail ? <span className="day__detail">{item.detail}</span> : null}
                </span>
                <span className="day__end">
                  {item.state === 'later' ? <span className="visually-hidden">Later</span> : <em>{STATE_WORD[item.state]}</em>}
                  {score(item)}
                </span>
              </Block>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
