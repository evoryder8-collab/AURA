import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import { painRamp, painWord } from '@/components/ui/pain'
import { fmtDay } from '@/lib/formatting/time'
import type { JourneyEntry } from './journey-layout'
import { useReveal } from './motion'

/** What the journey curve shows while there is one entry: the score itself, not a dot in an empty plot. */
export function JourneyFirst({ label, entry, spoken, className }: { label: string; entry: JourneyEntry; spoken: string; className?: string | undefined }) {
  const { ref, phase } = useReveal<HTMLElement>({ duration: 700 })
  return (
    <figure
      ref={ref}
      className={clsx('journey-first', className)}
      data-phase={phase}
      role="img"
      tabIndex={0}
      aria-label={`${label}, one entry: ${spoken}`}
      style={{ '--heat': painRamp(entry.value) } as CSSProperties}
    >
      <b className="journey-first__light">{entry.value}</b>
      <strong>{painWord(entry.value)}</strong>
      <span>
        {fmtDay(entry.at)}
        {entry.source ? `, ${entry.source}` : ''}
      </span>
      <small>The curve begins with a second entry.</small>
    </figure>
  )
}
