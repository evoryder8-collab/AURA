import { clsx } from 'clsx'
import { useId, type CSSProperties } from 'react'
import { painRamp, painWord } from '@/components/ui/pain'
import { splitAtGaps } from '@/domain/care'
import { drawnCurve, samplePath } from './curve'
import { useReveal } from './motion'
import './spark.css'

/**
 * A pain curve small enough for a list row. It fills whatever box it is given (96 by 36 by
 * default), draws once with a single CSS transition, and costs one observer: twenty on a page are fine.
 */
export function Spark({
  points,
  label,
  from,
  to,
  className,
  style,
}: {
  points: ReadonlyArray<{ readonly at: number; readonly value: number }>
  /** Starts the spoken sentence: "Left shoulder pain". */
  label: string
  from?: number
  to?: number
  className?: string
  style?: CSSProperties
}) {
  const id = useId().replace(/[^\w-]/g, '')
  const { ref, phase } = useReveal<HTMLSpanElement>({ duration: 900 })
  const sorted = [...points].sort((a, b) => a.at - b.at)
  const first = sorted[0]
  const last = sorted.at(-1)
  if (!first || !last) return null
  const start = from ?? first.at
  const span = Math.max(1, (to ?? last.at) - start)
  // A hundred units wide and high, stretched to the box; strokes keep their own width.
  const placed = sorted.map((point) => ({ at: point.at, x: span <= 1 ? 50 : ((point.at - start) / span) * 100, y: 100 - point.value * 10 }))
  const runs = splitAtGaps(placed, (point) => point.at)
  const end = placed.at(-1) as (typeof placed)[number]
  const path = runs.map((run) => samplePath(drawnCurve(run, 3, 1))).join('')
  return (
    <span
      ref={ref}
      className={clsx('spark', className)}
      style={{ ...style, '--heat': painRamp(last.value) } as CSSProperties}
      data-phase={phase}
      role="img"
      aria-label={sorted.length === 1 ? `${label}: ${last.value} out of 10` : `${label}: from ${first.value} to ${last.value} out of 10, ${painWord(last.value).toLowerCase()} most recently`}
    >
      <span className="spark__window">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="100">
              {[10, 8, 5.5, 3, 1, 0].map((value) => (
                <stop key={value} offset={1 - value / 10} stopColor={painRamp(value)} />
              ))}
            </linearGradient>
          </defs>
          <path d={path} className="spark__glow" stroke={`url(#${id})`} />
          <path d={path} stroke={`url(#${id})`} />
        </svg>
      </span>
      <span className="spark__dots" aria-hidden="true">
        {runs
          .filter((run) => run.length === 1 && run[0] !== end)
          .map((run) => (
            <i key={run[0]?.at} style={{ left: `${run[0]?.x}%`, top: `${run[0]?.y}%`, background: painRamp(10 - (run[0]?.y ?? 0) / 10) }} />
          ))}
        <i className="spark__latest" style={{ left: `${end.x}%`, top: `${end.y}%` }} />
      </span>
    </span>
  )
}
