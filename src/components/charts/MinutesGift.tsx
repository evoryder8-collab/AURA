import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import { Portrait } from '@/components/ui/Portrait'
import type { DemoPortrait } from '@/data/demo/model'
import { AnimatedNumber } from './AnimatedNumber'
import { useReveal } from './motion'
import './charts.css'
import './gift.css'

export type GiftPart = {
  readonly id: string
  readonly name: string
  readonly minutes: number
  readonly portrait?: DemoPortrait | undefined
  /** "on 4 visits", or the day of the visit. */
  readonly detail?: string | undefined
}

/** Extra care given freely: one warm amount, filled part by part by the people (or on the visits) it came from. */
export function MinutesGift({ parts, unit = 'extra minutes', className }: { parts: readonly GiftPart[]; unit?: string; className?: string }) {
  const { ref, phase } = useReveal<HTMLDivElement>({ duration: 1400 })
  const given = parts.filter((part) => part.minutes > 0)
  const total = given.reduce((sum, part) => sum + part.minutes, 0)
  let before = 0
  return (
    <div ref={ref} className={clsx('chart gift', className)} data-phase={phase}>
      <p className="gift__total">
        <span className="gradient-text">
          <AnimatedNumber value={total} duration={1400} />
        </span>{' '}
        <span className="gift__unit">{unit}</span>
      </p>
      {total > 0 ? (
        <>
          <span className="gift__glow" aria-hidden="true" />
          <span className="gift__bar" aria-hidden="true">
            {given.map((part) => {
              const style = { flexGrow: part.minutes, '--wait': `${(before / total) * 1000}ms`, '--fill': `${Math.max(180, (part.minutes / total) * 1000)}ms` } as CSSProperties
              before += part.minutes
              return (
                <span key={part.id} style={style}>
                  <i />
                </span>
              )
            })}
          </span>
          <ul className="gift__parts">
            {given.map((part) => (
              <li key={part.id}>
                <Portrait name={part.name} portrait={part.portrait} size="sm" />
                <span>
                  <strong>{part.name}</strong>
                  {part.detail ? <small>{part.detail}</small> : null}
                </span>
                <b className="num">
                  {part.minutes}
                  <small> min</small>
                </b>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}
