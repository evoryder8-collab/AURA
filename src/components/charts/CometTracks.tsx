import { clsx } from 'clsx'
import { useState, type CSSProperties } from 'react'
import { painRamp } from '@/components/ui/pain'
import { useReveal } from './motion'
import './charts.css'
import './comet.css'

export type CometRow = {
  readonly id: string
  readonly label: string
  /** `place` runs from 0 to 1 and right is always better, so for pain it is `1 - score / 10`. */
  readonly latest: { readonly place: number; readonly text: string }
  readonly first?: { readonly place: number; readonly text: string } | undefined
  /** The change in words: "5 points lower". */
  readonly change?: string | undefined
  /** Shown instead of the change while the row is pressed: "First on 10 Nov, latest on 15 Dec". */
  readonly detail?: string | undefined
  readonly tone?: 'pain' | 'measure'
  /** Whether the difference counts as a change at all, for its colour; without it any difference does. */
  readonly polarity?: 'better' | 'worse' | 'same' | undefined
}

/** "Then and now", one wide track per measure. A ghost marks the first value, the light rests on the latest, and right is always better. */
export function CometTracks({ label, rows, ends = ['Worse', 'Better'], className }: { label: string; rows: readonly CometRow[]; ends?: readonly [string, string]; className?: string }) {
  const { ref, phase } = useReveal<HTMLUListElement>({ duration: 1400 })
  const [open, setOpen] = useState<string | null>(null)
  return (
    <div className={clsx('comets', className)}>
      <ul ref={ref} className="comets__list" aria-label={label} data-phase={phase}>
        {rows.map((row, index) => (
          <Row key={row.id} row={row} index={index} open={open === row.id} onToggle={() => setOpen(open === row.id ? null : row.id)} />
        ))}
      </ul>
      <p className="comets__ends" aria-hidden="true">
        <span>{ends[0]}</span>
        <span>{ends[1]}</span>
      </p>
    </div>
  )
}

const clamp = (value: number) => Math.min(1, Math.max(0, value))

function Row({ row, index, open, onToggle }: { row: CometRow; index: number; open: boolean; onToggle: () => void }) {
  const { label, latest, first, change, detail, tone = 'measure', polarity } = row
  const to = clamp(latest.place)
  const from = clamp(first?.place ?? latest.place)
  const moved = first !== undefined && Math.abs(to - from) >= 0.005
  const direction = polarity ?? (!moved ? 'same' : to > from ? 'better' : 'worse')
  const style = {
    '--i': index,
    '--from': from,
    '--to': to,
    '--delta': to - from,
    ...(tone === 'pain' ? { '--start': painRamp(10 * (1 - from)), '--light': painRamp(10 * (1 - to)) } : {}),
  } as CSSProperties
  const body = (
    <>
      <span className="comets__label">{label}</span>
      <span className="comets__values">
        {first && moved ? (
          <>
            <span className="comets__was">{first.text}</span> <span className="comets__to">to</span>{' '}
          </>
        ) : null}
        <strong>{latest.text}</strong>
      </span>
      <span className="comets__track" aria-hidden="true">
        <span className="comets__rail">
          {moved ? (
            <>
              <span className="comets__stream" />
              <span className="comets__mover comets__mover--ghost">
                <i />
              </span>
            </>
          ) : null}
          <span className="comets__mover comets__mover--head">
            <i />
          </span>
        </span>
      </span>
      <span className="comets__change">
        <span data-shown={!open || undefined}>{change}</span>
        {detail ? (
          <span data-shown={open || undefined} aria-hidden={!open}>
            {detail}
          </span>
        ) : null}
      </span>
    </>
  )
  return (
    <li style={style} className={clsx('comets__item', `comets__item--${tone}`)} data-direction={direction}>
      {detail ? (
        <button type="button" className="comets__row" aria-expanded={open} onClick={onToggle}>
          {body}
        </button>
      ) : (
        <div className="comets__row">{body}</div>
      )}
    </li>
  )
}
