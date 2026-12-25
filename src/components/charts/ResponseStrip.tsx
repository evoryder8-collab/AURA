import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import { Portrait } from '@/components/ui/Portrait'
import type { DemoPortrait } from '@/data/demo/model'
import { fmtDay, fmtShortDate } from '@/lib/formatting/time'
import { plotSize, useReveal, useWidth } from './motion'
import { Reading } from './Reading'
import { useColumns } from './scrub'
import { placeLabels } from './text'
import './charts.css'
import './columns.css'

export type ResponseVisit = {
  readonly id: string
  readonly at: number
  /** -2 much worse to +2 much better; null when there was no reply. */
  readonly value: -2 | -1 | 0 | 1 | 2 | null
  /** The answer in words: "A little better". */
  readonly word: string
  readonly who: string
  readonly portrait?: DemoPortrait | undefined
}

const GUTTER = 62

/** How someone felt the day after each visit: the light rises when it was better and sinks when it was worse. */
export function ResponseStrip({
  label,
  visits,
  summary,
  className,
}: {
  label: string
  visits: readonly ResponseVisit[]
  /** What the line above the picture says at rest; touching a visit replaces it with that visit. Without it, the latest visit stands there. */
  summary?: string | undefined
  className?: string
}) {
  const { ref, phase } = useReveal<HTMLDivElement>({ duration: 1200 })
  const width = useWidth(ref, 320)
  const { narrow, tall } = plotSize(width)
  // A narrow strip gives its whole width to the visits; the words stand above and below them.
  const gutter = narrow ? 0 : GUTTER
  const reach = Math.round(tall * 0.52)
  const middle = reach + (narrow ? 14 : 0)
  const step = reach * 0.42
  const height = middle + reach + (narrow ? 14 : 0)
  const { index, plot } = useColumns({
    label,
    count: visits.length,
    width: width - gutter,
    describe: (position) => sentence(visits[position] as ResponseVisit),
  })
  const read = visits[index ?? visits.length - 1]
  if (!read) return <p className="muted">No visits yet</p>
  const slot = (width - gutter) / visits.length
  const dates = placeLabels(newestFirst(visits.map((visit, position) => ({ key: visit.id, text: fmtShortDate(visit.at), x: slot * (position + 0.5) }))), width - gutter + (narrow ? 0 : 8), 14, 8)
  const faces = !narrow && slot >= 30
  return (
    <div className={clsx('chart', className)} data-phase={phase}>
      <Reading summary={summary} active={index !== null} title={read.word}>
        {fmtDay(read.at)}, with {read.who}
      </Reading>
      <div ref={ref}>
        <div className="chart__plot response" {...plot} style={{ height: height + (faces ? 62 : 28), '--orb': `${Math.min(22, slot * 0.72)}px` } as CSSProperties}>
          <span className="response__line" style={{ top: middle, right: Math.max(0, gutter - 8) }} />
          {visits.map((visit, position) => (
            <span
              key={visit.id}
              className="chart__column response__visit"
              data-active={position === index || undefined}
              data-way={visit.value === null ? 'none' : visit.value > 0 ? 'up' : visit.value < 0 ? 'down' : 'same'}
              style={{ left: slot * position, width: slot, '--i': position, '--rise': `${-(visit.value ?? 0) * step}px`, '--middle': `${middle}px` } as CSSProperties}
            >
              {visit.value ? <i className="response__beam" style={{ height: Math.abs(visit.value) * step }} /> : null}
              <i className="response__light" />
            </span>
          ))}
          {faces
            ? visits.map((visit, position) => (
                <span key={visit.id} className="chart__face" style={{ left: slot * (position + 0.5), top: height + 8 }}>
                  <Portrait name={visit.who} portrait={visit.portrait} size="xs" />
                </span>
              ))
            : null}
          {dates.map((date) => (
            <span key={date.key} className="chart__date" style={{ left: date.left, bottom: 0 }}>
              {date.text}
            </span>
          ))}
          <span className="chart__scale" style={narrow ? { top: 8, left: 0, right: 'auto' } : { top: middle - step * 1.6 }}>
            Better
          </span>
          {narrow ? null : (
            <span className="chart__scale" style={{ top: middle }}>
              Same
            </span>
          )}
          <span className="chart__scale" style={narrow ? { top: height - 8, left: 0, right: 'auto' } : { top: middle + step * 1.6 }}>
            Worse
          </span>
        </div>
      </div>
    </div>
  )
}

const sentence = (visit: ResponseVisit) => `${visit.word} the day after ${fmtDay(visit.at)}, with ${visit.who}`

/** The latest date is the one that must show; earlier ones fill in where there is room. */
const newestFirst = <T,>(labels: T[]) => {
  const last = labels.at(-1)
  return last === undefined ? [] : [last, ...labels.slice(0, -1)]
}
