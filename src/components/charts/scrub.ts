import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

/**
 * Makes a chart one focusable, slider-like control: arrow keys step through its entries, Home and
 * End jump to the first and latest, Escape lets go. The spoken value is the entry in words.
 */
export function scrubberProps({
  label,
  count,
  index,
  describe,
  onIndex,
}: {
  label: string
  count: number
  /** The entry being read, or null when the chart is at rest (the latest entry is spoken). */
  index: number | null
  describe: (index: number) => string
  onIndex: (index: number | null) => void
}) {
  const current = index ?? count - 1
  const go = (next: number) => onIndex(Math.min(count - 1, Math.max(0, next)))
  const targets: Record<string, () => void> = {
    ArrowRight: () => go(current + 1),
    ArrowUp: () => go(current + 1),
    ArrowLeft: () => go(current - 1),
    ArrowDown: () => go(current - 1),
    Home: () => go(0),
    End: () => go(count - 1),
    Escape: () => onIndex(null),
  }
  return {
    role: 'slider',
    tabIndex: 0,
    'aria-label': label,
    'aria-orientation': 'horizontal' as const,
    'aria-valuemin': 1,
    'aria-valuemax': Math.max(1, count),
    'aria-valuenow': current + 1,
    'aria-valuetext': count > 0 ? describe(current) : 'No entries',
    onKeyDown: (event: KeyboardEvent) => {
      const move = count > 0 ? targets[event.key] : undefined
      if (!move) return
      event.preventDefault()
      move()
    },
  }
}

/** One slider-like control over evenly spaced columns: finger, pointer or arrow keys pick one. */
export function useColumns({ label, count, width, describe }: { label: string; count: number; width: number; describe: (index: number) => string }) {
  const [index, setIndex] = useState<number | null>(null)
  const pressed = useRef(false)
  const pick = (event: PointerEvent<HTMLElement>) => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left
    if (count > 0) setIndex(Math.min(count - 1, Math.max(0, Math.floor((x / width) * count))))
  }
  return {
    index,
    plot: {
      ...scrubberProps({ label, count, index, describe, onIndex: setIndex }),
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        pressed.current = true
        event.currentTarget.setPointerCapture?.(event.pointerId)
        pick(event)
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (event.pointerType === 'mouse' || pressed.current) pick(event)
      },
      onPointerUp: () => {
        pressed.current = false
      },
      // The finger turned out to be scrolling the page.
      onPointerCancel: () => {
        pressed.current = false
        setIndex(null)
      },
      onPointerLeave: (event: PointerEvent<HTMLElement>) => {
        if (event.pointerType === 'mouse') setIndex(null)
      },
      onBlur: () => setIndex(null),
    },
  }
}
