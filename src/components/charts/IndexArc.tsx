import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import { AnimatedNumber } from './AnimatedNumber'
import { easeBody, useReveal } from './motion'
import './charts.css'
import './arc.css'

const SIZE = 220
const RADIUS = 92
const SWEEP = 250
const START = 90 + (360 - SWEEP) / 2

const place = (share: number) => {
  const angle = ((START + SWEEP * share) * Math.PI) / 180
  return { x: SIZE / 2 + RADIUS * Math.cos(angle), y: SIZE / 2 + RADIUS * Math.sin(angle) }
}
const from = place(0)
const to = place(1)
const ARC = `M${from.x} ${from.y}A${RADIUS} ${RADIUS} 0 1 1 ${to.x} ${to.y}`

/** One measure from 0 to 100, higher is better. A quiet mark stays where it was first. */
export function IndexArc({ label, value, first, caption, className }: { label: string; value: number; first?: number | undefined; caption?: string; className?: string }) {
  const { ref, phase } = useReveal<HTMLDivElement>({ duration: 1300 })
  const share = Math.min(1, Math.max(0, value / 100))
  const start = Math.min(1, Math.max(0, (first ?? 0) / 100))
  const was = first === undefined ? null : place(start)
  const head = place(share)
  return (
    <div
      ref={ref}
      className={clsx('chart index-arc', className)}
      data-phase={phase}
      role="img"
      tabIndex={0}
      aria-label={`${label}: ${Math.round(value)} out of 100${first === undefined ? '' : `, first ${Math.round(first)}`}${caption ? `. ${caption}` : ''}`}
      style={{ '--share': share, '--from': start, '--turn': `${SWEEP * (start - share)}deg` } as CSSProperties}
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <defs>
          <linearGradient id="index-arc-light" x1="0" x2="1" y1="1" y2="0.2">
            <stop offset="0" stopColor="#a48bff" />
            <stop offset="0.5" stopColor="#6fa8ff" />
            <stop offset="1" stopColor="#5ef0d6" />
          </linearGradient>
        </defs>
        <path className="index-arc__track" d={ARC} />
        <path className="index-arc__glow" d={ARC} pathLength={1} />
        <path className="index-arc__fill" d={ARC} pathLength={1} />
      </svg>
      {was ? <i className="index-arc__first" style={{ left: `${(was.x / SIZE) * 100}cqw`, top: `${(was.y / SIZE) * 100}cqw` }} aria-hidden="true" /> : null}
      <span className="index-arc__turner" aria-hidden="true">
        <i style={{ left: `${((head.x / SIZE) * 100 - 50).toFixed(2)}cqw`, top: `${((head.y / SIZE) * 100 - 50).toFixed(2)}cqw` }} />
      </span>
      <span className="index-arc__figure" aria-hidden="true">
        <AnimatedNumber value={value} from={first ?? 0} duration={1300} ease={easeBody} className="index-arc__number" />
        <span>out of 100</span>
      </span>
      {caption ? (
        <p className="index-arc__caption" aria-hidden="true">
          {caption}
        </p>
      ) : null}
    </div>
  )
}
