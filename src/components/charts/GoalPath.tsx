import { clsx } from 'clsx'
import { useId } from 'react'
import { splitAtGaps } from '@/domain/care'
import { fmtDay, fmtShortDate } from '@/lib/formatting/time'
import { drawnCurve, samplePath } from './curve'
import { plotSize, useReveal, useWidth } from './motion'
import { Reading } from './Reading'
import { RunFade } from './RunFade'
import { useColumns } from './scrub'
import { placeDates, textWidth } from './text'
import './charts.css'
import './goal.css'

export type GoalRating = { readonly id: string; readonly at: number; /** 0 to 10, higher is easier. */ readonly value: number }

const TOP = 34
/** Where a number stands for a step at `y`: over it, and over the line of the goal too where it would be crossed by it. */
const above = (y: number) => (y > TOP + 14 && y < TOP + 42 ? TOP + 14 : y)

/** The way to a goal: every rating is a step, and the path climbs towards the line where it is easy. */
export function GoalPath({ label, points, summary, className }: { label: string; points: readonly GoalRating[]; summary?: string | undefined; className?: string }) {
  const id = useId().replace(/[^\w-]/g, '')
  const { ref, phase } = useReveal<HTMLDivElement>({ duration: 1300 })
  const width = useWidth(ref, 320)
  const { narrow, tall } = plotSize(width)
  // The glow of the latest rating needs room beside it, inside the chart.
  const room = narrow ? width - 20 : width - Math.ceil(textWidth('Not possible', 14, 500)) - 20
  const say = (value: number) => `${value} out of 10`
  const { index, plot } = useColumns({
    label,
    count: points.length,
    width: room,
    describe: (position) => `${say(points[position]?.value ?? 0)}, ${fmtDay(points[position]?.at ?? 0)}`,
  })
  const first = points[0]
  const last = points.at(-1)
  if (!first || !last) return <p className="muted">Not rated yet</p>
  const read = points[index ?? points.length - 1] ?? last
  const slot = room / points.length
  const floor = TOP + tall
  const steps = points.map((point, position) => ({ ...point, x: slot * (position + 0.5), y: floor - (Math.min(10, Math.max(0, point.value)) / 10) * tall }))
  const runs = splitAtGaps(steps, (step) => step.at)
  const paths = runs.map((run) => samplePath(drawnCurve(run, narrow ? 7 : 14)))
  const bridges = runs.slice(1).map((run, position) => `M${runs[position]?.at(-1)?.x} ${runs[position]?.at(-1)?.y}L${run[0]?.x} ${run[0]?.y}`)
  const end = steps.at(-1) as (typeof steps)[number]
  const line = { d: paths.join(''), fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, stroke: `url(#${id}-light)` }
  const dates = placeDates(points.map((point, position) => ({ key: point.id, text: fmtShortDate(point.at), x: slot * (position + 0.5) })), room, narrow)
  return (
    <div className={clsx('chart', className)} data-phase={phase}>
      <Reading summary={summary} active={index !== null} title={say(read.value)}>
        {fmtDay(read.at)}
      </Reading>
      <div ref={ref}>
        <div className="chart__plot goal-path" {...plot} style={{ height: floor + 30 }}>
          <span className="goal-path__summit" style={{ top: TOP, width: room }} />
          <span className="goal-path__floor" style={{ top: floor, width: room }} />
          <div className="goal-path__window" style={{ width: room, height: floor }}>
            <svg width={room} height={floor} aria-hidden="true">
              <defs>
                <linearGradient id={`${id}-light`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={floor} y2={TOP}>
                  <stop offset="0" stopColor="#a48bff" />
                  <stop offset="0.5" stopColor="#6fa8ff" />
                  <stop offset="1" stopColor="#5ef0d6" />
                </linearGradient>
                <linearGradient id={`${id}-under`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="#6fa8ff" stopOpacity="0.34" />
                  <stop offset="1" stopColor="#6fa8ff" stopOpacity="0" />
                </linearGradient>
                <RunFade id={`${id}-soft`} runs={runs} width={room} height={floor} reach={slot} />
              </defs>
              <g mask={`url(#${id}-soft)`}>
                {paths.map((path, position) =>
                  path ? <path key={position} d={`${path}L${runs[position]?.at(-1)?.x} ${floor}L${runs[position]?.[0]?.x} ${floor}Z`} fill={`url(#${id}-under)`} /> : null,
                )}
              </g>
              <path d={bridges.join('')} className="goal-path__bridge" />
              <path {...line} strokeWidth={16} strokeOpacity={0.12} />
              <path {...line} strokeWidth={narrow ? 5 : 6} />
              {steps.slice(0, -1).map((step) => (
                <circle key={step.id} cx={step.x} cy={step.y} r={narrow ? 3 : 4} fill="#fff" />
              ))}
            </svg>
          </div>
          <i className="goal-path__light" style={{ left: end.x, top: end.y }} />
          {steps.map((step, position) => {
            const labelled = index === null ? position === 0 || position === steps.length - 1 : position === index
            return (
              <span key={step.id} className="chart__column" data-active={position === index || undefined} style={{ left: slot * position, width: slot }}>
                {labelled ? (
                  <b className="goal-path__value" style={{ top: above(step.y) }}>
                    {step.value}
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
          <span className="chart__scale" style={narrow ? { top: TOP - 13, left: 0, right: 'auto' } : { top: TOP }}>
            Easy
          </span>
          {narrow ? null : (
            <span className="chart__scale" style={{ top: floor }}>
              Not possible
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
