import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const easeOut = (t: number) => 1 - (1 - t) ** 3
/** Sets off at once and settles: for a light that travels a path. */
export const easeTravel = (t: number) => Math.sin((t * Math.PI) / 2)
/** Sets off gently and settles, the way a body moves. */
export const easeBody = (t: number) => (1 - Math.cos(t * Math.PI)) / 2

/** Calls `frame` with 0 to 1 over `duration` ms; returns the way to stop it. */
export function tween(duration: number, frame: (t: number) => void, done?: () => void) {
  const started = performance.now()
  let handle = requestAnimationFrame(function step(now) {
    const t = Math.min(1, Math.max(0, (now - started) / duration))
    frame(t)
    if (t < 1) handle = requestAnimationFrame(step)
    else done?.()
  })
  return () => cancelAnimationFrame(handle)
}

export type RevealPhase = 'waiting' | 'running' | 'done'

/**
 * The one entrance every chart shares. It waits until a quarter of the element is on screen, then
 * runs once from 0 to 1, eased; `onFrame` receives that value and `phase` drives CSS transitions.
 * With reduced motion (or no IntersectionObserver) the chart is born finished. Change `replay` to
 * run it again, for example when the data changes. `ready: false` holds the start back.
 */
export function useReveal<E extends Element>({
  duration = 1200,
  ease = easeOut,
  onFrame,
  replay,
  ready = true,
}: { duration?: number; ease?: ((t: number) => number) | undefined; onFrame?: (progress: number) => void; replay?: string | number | undefined; ready?: boolean } = {}): {
  ref: RefObject<E | null>
  phase: RevealPhase
  progress: RefObject<number>
} {
  const ref = useRef<E>(null)
  const progress = useRef(0)
  const frame = useRef(onFrame)
  const [phase, setPhase] = useState<RevealPhase>('waiting')

  useLayoutEffect(() => {
    frame.current = onFrame
  })

  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const show = (value: number) => {
      progress.current = value
      frame.current?.(value)
    }
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      show(1)
      setPhase('done')
      return
    }
    show(0)
    setPhase('waiting')
    if (!ready) return
    let stop: (() => void) | undefined
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.intersectionRatio >= 0.25)) return
        observer.disconnect()
        setPhase('running')
        stop = tween(
          duration,
          (t) => show(ease(t)),
          () => setPhase('done'),
        )
      },
      { threshold: [0.25] },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
      stop?.()
    }
  }, [duration, ease, replay, ready])

  return { ref, phase, progress }
}

/** The element's content width, kept current; `fallback` stands in until it is measured (and in tests). */
export function useWidth<E extends Element>(ref: RefObject<E | null>, fallback: number) {
  const [width, setWidth] = useState(fallback)
  const watched = useRef<{ element: E; stop: () => void } | null>(null)
  // A chart may swap its element, for example from one entry to a curve, so it is looked up after every render.
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || element === watched.current?.element) return
    watched.current?.stop()
    const measure = () => {
      if (element.clientWidth > 0) setWidth(element.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    watched.current = { element, stop: () => observer.disconnect() }
  })
  useLayoutEffect(
    () => () => {
      watched.current?.stop()
      watched.current = null
    },
    [],
  )
  return width
}

/** How tall the small charts stand for the width they are given; a narrow one also gives up the words beside its scale. */
export const plotSize = (width: number) => ({ narrow: width < 240, tall: width < 240 ? 74 : width < 400 ? 150 : 190 })

/** Runs `frame` with 0 to 1 while `playing`, then calls `onEnd`; stopping early calls nothing. */
export function usePlayback(playing: boolean, duration: number, frame: (t: number) => void, onEnd?: () => void) {
  const latest = useRef({ frame, onEnd })
  useLayoutEffect(() => {
    latest.current = { frame, onEnd }
  })
  useEffect(() => {
    if (!playing) return
    return tween(
      duration,
      (t) => latest.current.frame(t),
      () => latest.current.onEnd?.(),
    )
  }, [playing, duration])
}
