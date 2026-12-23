import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import { fmtDay, fmtShortDate } from '@/lib/formatting/time'
import { useReveal, useWidth } from './motion'
import { useColumns } from './scrub'
import { placeLabels, textWidth } from './text'
import './charts.css'
import './columns.css'

export type LevelPoint = { readonly id: string; readonly at: number; readonly value: number; readonly who?: string | undefined }

const TALL = 150
const TOP = 30

/** One measure per visit as columns of light. All start at the first level and settle at their own, so the change is what moves. */
export function LevelBars({
  label,
  points,
  max = 10,
  ends,
  format = (value) => `${value} out of ${max}`,
  className,
}: {
  label: string
  points: readonly LevelPoint[]
  max?: number
  /** What the bottom and the top of the scale mean: ["Supple", "Very stiff"]. */
  ends: readonly [string, string]
  format?: (value: number) => string
  className?: string
}) {
  const { ref, phase } = useReveal<HTMLDivElement>({ duration: 1200 })
  const width = useWidth(ref, 320)
  const gutter = Math.ceil(Math.max(textWidth(ends[0], 14, 500), textWidth(ends[1], 14, 500))) + 16
  const room = width - gutter
  const detail = (point: LevelPoint) => `${fmtDay(point.at)}${point.who ? `, with ${point.who}` : ''}`
  const { index, plot } = useColumns({
    label,
    count: points.length,
    width: room,
    describe: (position) => {
      const point = points[position] as LevelPoint
      return `${format(point.value)}, ${detail(point)}`
    },
  })
  const first = points[0]
  const last = points.at(-1)
  if (!first || !last) return <p className="muted">No measurements yet</p>
  const read = points[index ?? points.length - 1] ?? last
  const slot = room / points.length
  const high = (value: number) => Math.max(10, (Math.min(max, Math.max(0, value)) / max) * TALL)
  const dates = placeLabels(
    [last, first, ...points.slice(1, -1)].map((point) => ({ key: point.id, text: fmtShortDate(point.at), x: slot * (points.indexOf(point) + 0.5) })),
    room + 8,
    14,
    8,
  )
  return (
    <div className={clsx('chart', className)} data-phase={phase}>
      <p className="chart__reading" aria-hidden="true">
        <strong>{format(read.value)}</strong>
        <span>{detail(read)}</span>
      </p>
      <div ref={ref}>
        <div className="chart__plot levels" {...plot} style={{ height: TOP + TALL + 30 }}>
          {points.length > 1 ? <span className="levels__first" style={{ top: TOP + TALL - high(first.value), left: slot / 2, width: slot * (points.length - 1) }} /> : null}
          {points.map((point, position) => {
            const labelled = index === null ? position === 0 || point === last : position === index
            return (
              <span
                key={point.id}
                className="chart__column levels__slot"
                data-active={position === index || undefined}
                data-latest={point === last || undefined}
                style={
                  {
                    left: slot * position,
                    width: slot,
                    height: TOP + TALL,
                    '--i': position,
                    '--from': `${high(point.value) - high(first.value)}px`,
                    '--bar': `${Math.max(7, Math.min(26, slot * 0.56))}px`,
                  } as CSSProperties
                }
              >
                <span className="levels__window">
                  <i style={{ height: high(point.value) }} />
                </span>
                {labelled ? (
                  <b className="levels__value" style={{ bottom: high(point.value) + 5 }}>
                    {point.value}
                  </b>
                ) : null}
              </span>
            )
          })}
          {dates.map((date) => (
            <span key={date.key} className="chart__date" style={{ left: date.left, bottom: 0 }}>
              {date.text}
            </span>
          ))}
          <span className="chart__scale" style={{ top: TOP + 8 }}>
            {ends[1]}
          </span>
          <span className="chart__scale" style={{ top: TOP + TALL - 8 }}>
            {ends[0]}
          </span>
        </div>
      </div>
    </div>
  )
}
