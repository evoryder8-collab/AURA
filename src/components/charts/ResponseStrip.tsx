import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import { Portrait } from '@/components/ui/Portrait'
import type { DemoPortrait } from '@/data/demo/model'
import { fmtDay, fmtShortDate } from '@/lib/formatting/time'
import { useReveal, useWidth } from './motion'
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

const STEP = 33
const MIDDLE = 78
const GUTTER = 62

/** How someone felt the day after each visit: the light rises when it was better and sinks when it was worse. */
export function ResponseStrip({ label, visits, className }: { label: string; visits: readonly ResponseVisit[]; className?: string }) {
  const { ref, phase } = useReveal<HTMLDivElement>({ duration: 1200 })
  const width = useWidth(ref, 320)
  const { index, plot } = useColumns({
    label,
    count: visits.length,
    width: width - GUTTER,
    describe: (position) => sentence(visits[position] as ResponseVisit),
  })
  const read = visits[index ?? visits.length - 1]
  if (!read) return <p className="muted">No visits yet</p>
  const slot = (width - GUTTER) / visits.length
  const dates = placeLabels(newestFirst(visits.map((visit, position) => ({ key: visit.id, text: fmtShortDate(visit.at), x: slot * (position + 0.5) }))), width - GUTTER + 8, 14, 8)
  const faces = slot >= 30
  return (
    <div className={clsx('chart', className)} data-phase={phase}>
      <p className="chart__reading" aria-hidden="true">
        <strong>{read.word}</strong>
        <span>
          The day after {fmtDay(read.at)}, with {read.who}
        </span>
      </p>
      <div ref={ref}>
        <div className="chart__plot response" {...plot} style={{ height: MIDDLE * 2 + (faces ? 62 : 28), '--orb': `${Math.min(22, slot * 0.72)}px` } as CSSProperties}>
          <span className="response__line" style={{ top: MIDDLE, right: GUTTER - 8 }} />
          {visits.map((visit, position) => (
            <span
              key={visit.id}
              className="chart__column response__visit"
              data-active={position === index || undefined}
              data-way={visit.value === null ? 'none' : visit.value > 0 ? 'up' : visit.value < 0 ? 'down' : 'same'}
              style={{ left: slot * position, width: slot, '--i': position, '--rise': `${-(visit.value ?? 0) * STEP}px`, '--middle': `${MIDDLE}px` } as CSSProperties}
            >
              {visit.value ? <i className="response__beam" style={{ height: Math.abs(visit.value) * STEP }} /> : null}
              <i className="response__light" />
            </span>
          ))}
          {faces
            ? visits.map((visit, position) => (
                <span key={visit.id} className="chart__face" style={{ left: slot * (position + 0.5), top: MIDDLE * 2 + 8 }}>
                  <Portrait name={visit.who} portrait={visit.portrait} size="xs" />
                </span>
              ))
            : null}
          {dates.map((date) => (
            <span key={date.key} className="chart__date" style={{ left: date.left, bottom: 0 }}>
              {date.text}
            </span>
          ))}
          <span className="chart__scale" style={{ top: MIDDLE - STEP * 1.6 }}>
            Better
          </span>
          <span className="chart__scale" style={{ top: MIDDLE }}>
            Same
          </span>
          <span className="chart__scale" style={{ top: MIDDLE + STEP * 1.6 }}>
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
