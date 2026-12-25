import { clsx } from 'clsx'
import { useLayoutEffect, useRef } from 'react'
import { easeOut, tween, useReveal } from './motion'
import './number.css'

/**
 * A number that counts to its value when it first scrolls into view, and again from the old value
 * when it changes. The room for the final text is held from the start, and screen readers only
 * ever hear the final value.
 */
export function AnimatedNumber({
  value,
  from = 0,
  format = (current) => String(Math.round(current)),
  duration = 1100,
  ease,
  className,
}: {
  value: number
  from?: number
  format?: (value: number) => string
  duration?: number
  ease?: (t: number) => number
  className?: string
}) {
  const live = useRef<HTMLSpanElement>(null)
  const shown = useRef(from)
  const write = (current: number) => {
    shown.current = current
    if (live.current) live.current.textContent = format(current)
  }
  const { ref, phase, progress } = useReveal<HTMLSpanElement>({ duration, ease, onFrame: (p) => write(from + (value - from) * p) })
  const settled = useRef(value)

  useLayoutEffect(() => {
    if (settled.current === value) return
    settled.current = value
    // Before the entrance has run, the new value is simply what it will count to.
    if (progress.current < 1) return
    const start = shown.current
    return tween(500, (t) => write(start + (value - start) * easeOut(t)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const text = format(value)
  const widest = format(from).length > text.length ? format(from) : text
  return (
    <span ref={ref} className={clsx('anumber', className)} data-phase={phase}>
      <span className="visually-hidden">{text}</span>
      <span className="anumber__room" aria-hidden="true">
        {widest}
      </span>
      <span ref={live} className="anumber__live" aria-hidden="true">
        {text}
      </span>
    </span>
  )
}
