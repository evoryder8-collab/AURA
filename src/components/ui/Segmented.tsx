import { clsx } from 'clsx'
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

/** `unavailable` keeps the option focusable but inert, and gives the reason as its description. */
export type SegmentedOption<T extends string> = { value: T; label: ReactNode; ariaLabel?: string; unavailable?: string | undefined }

const TWO_LINES = 60

/** Column counts worth trying, widest first; only full rows, because a leftover option on its own line reads as a different control. */
const columnChoices = (count: number) => Array.from({ length: count }, (_, index) => count - index).filter((columns) => count % columns === 0)

/** A single-choice group of buttons; each option is a real button with a pressed state. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string
  value: T
  options: ReadonlyArray<SegmentedOption<T>>
  onChange: (value: T) => void
  className?: string
}) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const count = options.length
  const [columns, setColumns] = useState(count)
  const labels = options.map((option) => (typeof option.label === 'string' ? option.label : option.value)).join('|')

  useLayoutEffect(() => {
    const element = root.current
    const parent = element?.parentElement
    if (!element || !parent) return
    const measure = () => {
      const buttons = [...element.querySelectorAll('button')]
      // Labels may wrap onto a second line; a third, or a word wider than its column, means too many in a row.
      const fits = columnChoices(count).find((choice) => {
        element.style.setProperty('--cols', String(choice))
        return buttons.every((button) => button.scrollWidth <= button.clientWidth && button.offsetHeight <= TWO_LINES)
      })
      setColumns(fits ?? 1)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [count, labels])

  const index = options.findIndex((option) => option.value === value)
  return (
    <div
      ref={root}
      className={clsx('segmented', className)}
      role="group"
      aria-label={label}
      style={
        {
          '--cols': columns,
          '--rows': Math.ceil(count / columns),
          '--col': index % columns,
          '--row': Math.floor(index / columns),
        } as CSSProperties
      }
    >
      {index >= 0 ? <span className="segmented__thumb" aria-hidden="true" /> : null}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          aria-label={option.ariaLabel}
          aria-disabled={option.unavailable ? true : undefined}
          aria-describedby={option.unavailable ? `${id}-${option.value}` : undefined}
          onClick={() => {
            if (!option.unavailable) onChange(option.value)
          }}
        >
          {option.label}
        </button>
      ))}
      {options.map((option) =>
        option.unavailable ? (
          <span key={option.value} id={`${id}-${option.value}`} className="visually-hidden">
            {option.unavailable}
          </span>
        ) : null,
      )}
    </div>
  )
}
