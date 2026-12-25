import { clsx } from 'clsx'
import { useId, type CSSProperties } from 'react'
import { painRamp, painWord } from '@/components/ui/pain'
import { splitAtGaps } from '@/domain/care'
import { drawnCurve, samplePath } from './curve'
import { useReveal } from './motion'
import './spark.css'

const RAMP = [10, 8, 5.5, 3, 1, 0]
/** How far in from each end of a stretch the light under it reaches full strength, in hundredths of the width. */
const FADE = 14

/**
 * A pain curve small enough for a list row, always on the whole 0 to 10 scale. It fills whatever box it is given
 * (120 by 48 by default), draws once with a single CSS transition, and costs one observer: twenty on a page are fine.
 * Dots bridge the days without an entry. With `ends` it is a small chart: both scores and both dates stand at its ends.
 */
export function Spark({
  points,
  label,
  from,
  to,
  ends,
  className,
  style,
}: {
  points: ReadonlyArray<{ readonly at: number; readonly value: number }>
  /** Starts the spoken sentence: "Left shoulder pain". */
  label: string
  from?: number
  to?: number
  /** What to write under the first and the latest score, usually their dates. */
  ends?: readonly [string, string]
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
  const lines = runs.map((run) => samplePath(drawnCurve(run, 3, 1)))
  const path = lines.join('')
  const fill = lines.map((line, index) => (line ? `${line}L${runs[index]?.at(-1)?.x} 100L${runs[index]?.[0]?.x} 100Z` : '')).join('')
  // The light under a stretch fades out at both its ends, so a stop in the entries is never a wall.
  const shade = runs.flatMap((run) => {
    const [left, right] = [run[0]?.x ?? 0, run.at(-1)?.x ?? 0]
    const reach = Math.min(FADE, (right - left) / 2)
    return [[left, 0], [left + reach, 1], [right - reach, 1], [right, 0]] as const
  })
  const bridges = runs
    .slice(1)
    .map((run, index) => `M${runs[index]?.at(-1)?.x} ${runs[index]?.at(-1)?.y}L${run[0]?.x} ${run[0]?.y}`)
    .join('')
  return (
    <span
      ref={ref}
      className={clsx('spark', ends && 'spark--ends', className)}
      style={{ ...style, '--heat': painRamp(last.value) } as CSSProperties}
      data-phase={phase}
      role="img"
      aria-label={sorted.length === 1 ? `${label}: ${last.value} out of 10` : `${label}: from ${first.value} to ${last.value} out of 10, ${painWord(last.value).toLowerCase()} most recently`}
    >
      <span className="spark__window">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="100">
              {RAMP.map((value) => (
                <stop key={value} offset={1 - value / 10} stopColor={painRamp(value)} />
              ))}
            </linearGradient>
            <linearGradient id={`${id}-fill`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="100">
              {RAMP.map((value) => (
                <stop key={value} offset={1 - value / 10} stopColor={painRamp(value)} stopOpacity={(value / 10) * 0.6} />
              ))}
            </linearGradient>
            <linearGradient id={`${id}-shade`} gradientUnits="userSpaceOnUse" x1="0" x2="100" y1="0" y2="0">
              {shade.map(([x, light], index) => (
                <stop key={index} offset={x / 100} stopColor="#fff" stopOpacity={light} />
              ))}
            </linearGradient>
            <mask id={`${id}-soft`} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
              <rect width="100" height="100" fill={`url(#${id}-shade)`} />
            </mask>
          </defs>
          <path d={fill} className="spark__fill" style={{ fill: `url(#${id}-fill)` }} mask={`url(#${id}-soft)`} />
          <path d={bridges} className="spark__bridge" />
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
        {ends ? (
          <>
            <b className="spark__first num" style={{ top: `${placed[0]?.y}%` }}>
              {first.value}
            </b>
            <b className="spark__last num" style={{ top: `${end.y}%` }}>
              {last.value}
            </b>
          </>
        ) : null}
      </span>
      {ends ? (
        <span className="spark__dates" aria-hidden="true">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </span>
      ) : null}
    </span>
  )
}
