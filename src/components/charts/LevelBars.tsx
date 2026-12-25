import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import { fmtDay, fmtShortDate } from '@/lib/formatting/time'
import { plotSize, useReveal, useWidth } from './motion'
import { Reading } from './Reading'
import { useColumns } from './scrub'
import { placeDates, textWidth } from './text'
import './charts.css'
import './columns.css'

export type LevelPoint = { readonly id: string; readonly at: number; readonly value: number; readonly who?: string | undefined }

const TOP = 26

/** One measure per visit as columns of light. All start at the first level and settle at their own, so the change is what moves. */
export function LevelBars({
  label,
  points,
  max = 10,
  ends,
  format = (value) => `${value} out of ${max}`,
  summary,
  className,
}: {
  label: string
  points: readonly LevelPoint[]
  max?: number
  /** What the bottom and the top of the scale mean: ["Supple", "Very stiff"]. */
  ends: readonly [string, string]
  format?: (value: number) => string
  /** What the line above the picture says at rest; touching a column replaces it with that visit. Without it, the latest stands there. */
  summary?: string | undefined
  className?: string
}) {
  const { ref, phase } = useReveal<HTMLDivElement>({ duration: 1200 })
  const width = useWidth(ref, 320)
  const { narrow, tall } = plotSize(width)
  const gutter = narrow ? 0 : Math.ceil(Math.max(textWidth(ends[0], 14, 500), textWidth(ends[1], 14, 500))) + 16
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
  const high = (value: number) => Math.max(10, (Math.min(max, Math.max(0, value)) / max) * tall)
  const dates = placeDates(points.map((point, position) => ({ key: point.id, text: fmtShortDate(point.at), x: slot * (position + 0.5) })), narrow ? room : room + 8, narrow)
  return (
    <div className={clsx('chart', className)} data-phase={phase}>
      <Reading summary={summary} active={index !== null} title={format(read.value)}>
        {detail(read)}
      </Reading>
      <div ref={ref}>
        <div className="chart__plot levels" {...plot} style={{ height: TOP + tall + 30 }}>
          {/* It stops short of the latest number, which may stand right on it. */}
          {points.length > 1 ? <span className="levels__first" style={{ top: TOP + tall - high(first.value), left: slot / 2, width: slot * (points.length - 1) - 16 }} /> : null}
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
                    height: TOP + tall,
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
          {narrow
            ? null
            : [ends[1], ends[0]].map((end, position) => (
                <span key={end} className="chart__scale" style={{ top: position === 0 ? TOP + 8 : TOP + tall - 8 }}>
                  {end}
                </span>
              ))}
        </div>
      </div>
    </div>
  )
}
