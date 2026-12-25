import { clsx } from 'clsx'
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { painRamp, painWord } from '@/components/ui/pain'
import './heat-scale.css'

/** As wide as the knob in heat-scale.css: its centre travels between the two rounded ends. */
const KNOB = 56
const STEPS = Array.from({ length: 11 }, (_, score) => score)

const easeWord = (score: number) => (score <= 0 ? 'Not possible' : score <= 3 ? 'Hard' : score <= 6 ? 'Manageable' : score <= 9 ? 'Mostly easy' : 'Easy')

/**
 * How strong is it, from 0 to 10, with one thumb: slide or tap, and the light follows. `onSlide` reports the finger
 * between two scores while it is down, so a body can warm with it; `onChange` gets the whole score once it lifts.
 * Nothing is chosen until then. Underneath is a real range input for the keyboard and for screen readers.
 */
export function HeatScale({
  label,
  heading,
  value,
  onChange,
  onSlide,
  last,
  tone = 'pain',
  className,
}: {
  /** The whole question, for screen readers: "Pain in Left shoulder, 0 to 10". */
  label: string
  /** The question as it is printed above the track; the chosen score answers it on the right. */
  heading?: ReactNode
  value: number | null
  onChange: (value: number) => void
  onSlide?: (value: number | null) => void
  /** Last time's score, a ring to slide away from or back to. The page says it in words. */
  last?: number | undefined
  tone?: 'pain' | 'ease'
  className?: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const finger = useRef<number | null>(null)
  const [slide, setSlide] = useState<number | null>(null)
  const at = slide ?? value
  const score = at === null ? null : Math.round(at)
  const word = tone === 'pain' ? painWord : easeWord

  const move = (next: number | null) => {
    finger.current = next
    setSlide(next)
    onSlide?.(next)
  }
  const place = (event: PointerEvent) => {
    const box = track.current?.getBoundingClientRect()
    if (!box || box.width <= KNOB) return null
    return Math.min(10, Math.max(0, ((event.clientX - box.left - KNOB / 2) / (box.width - KNOB)) * 10))
  }
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    move(place(event))
  }
  const onPointerMove = (event: PointerEvent) => {
    if (finger.current !== null) move(place(event))
  }
  const onPointerUp = () => {
    const chosen = finger.current
    move(null)
    if (chosen !== null) onChange(Math.round(chosen))
  }
  // Zero is an answer too, but the range input already stands there while nothing is chosen, so it would report no change.
  const onKeyDown = (event: KeyboardEvent) => {
    const digit = /^[0-9]$/.test(event.key) ? Number(event.key) : null
    const settles = value === null && ['Home', 'ArrowLeft', 'ArrowDown', 'PageDown', 'Enter', ' '].includes(event.key)
    if (digit === null && !settles) return
    event.preventDefault()
    onChange(digit ?? 0)
  }

  return (
    <div
      className={clsx('heat-scale', `heat-scale--${tone}`, className)}
      data-empty={score === null || undefined}
      data-sliding={slide !== null || undefined}
      style={{ '--at': at ?? 0, '--heat': tone === 'pain' ? painRamp(at ?? 0) : 'var(--aqua)' } as CSSProperties}
    >
      {heading ? (
        <p className="heat-scale__head">
          <span>{heading}</span>
          <strong aria-hidden="true">{score === null ? '' : word(score)}</strong>
        </p>
      ) : null}
      <div
        ref={track}
        className="heat-scale__track"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        // A scroll that began on the track is not an answer.
        onPointerCancel={() => move(null)}
      >
        <input
          type="range"
          min={0}
          max={10}
          step={1}
          value={score ?? 0}
          aria-label={label}
          aria-valuetext={score === null ? 'Not chosen yet' : `${score} out of 10, ${word(score).toLowerCase()}`}
          onChange={(event) => onChange(Number(event.target.value))}
          onKeyDown={onKeyDown}
        />
        <span className="heat-scale__light" aria-hidden="true" />
        <span className="heat-scale__steps" aria-hidden="true">
          {STEPS.map((step) => (
            <i key={step} data-last={step === last || undefined} />
          ))}
        </span>
        <span className="heat-scale__knob num" aria-hidden="true">
          {score}
        </span>
      </div>
      <p className="heat-scale__ends" aria-hidden="true">
        <span>{word(0)}</span>
        {score === null ? <span className="heat-scale__hint">Slide or tap</span> : null}
        <span>{tone === 'pain' ? 'Worst' : 'Easy'}</span>
      </p>
    </div>
  )
}
