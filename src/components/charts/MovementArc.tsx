import { clsx } from 'clsx'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { AnatomicalSide, BodyFigure, RomMovement } from '@/domain/care'
import type { Mover } from '@/features/body/mover'
import { clampDegrees } from '@/features/body/pose'
import { movementStill } from '@/features/body/stills'
import { easeBody, useReveal } from './motion'
import { composeMovement, LABEL, type Spot } from './movement-scene'
import './charts.css'
import './number.css'
import './movement.css'

/** How long the entrance waits for the live figure before it starts with the still picture instead. */
const PATIENCE = 1500
/** Pixels the band's glow reaches on either side. */
const GLOW = 13
const path = (points: readonly Spot[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`

/**
 * How far someone can move, shown by their own figure: it moves from the first measurement to the latest, the arc opens
 * with it, and a mark shows the typical range. Until the live figure is there, or without WebGL, a still picture of the
 * same figure at the nearest angle stands in; the arc is always exact.
 */
export function MovementArc({
  figure,
  movement,
  side = 'centre',
  label,
  latest,
  first,
  typical,
  caption,
  className,
}: {
  /** Which body the client has. */
  figure: BodyFigure
  movement: RomMovement
  /** The person's own left or right. Seen from the front, their left is on the right of the picture. */
  side?: AnatomicalSide
  /** "Turning the head to the left". */
  label: string
  latest: number
  first?: number | undefined
  typical: number
  /** One line under the picture: "8 degrees less than at first". */
  caption?: string | undefined
  className?: string
}) {
  const id = useId().replace(/[^\w-]/g, '')
  const start = first ?? 0
  const [angle, setAngle] = useState(latest)
  const stage = useRef<HTMLDivElement>(null)
  const number = useRef<HTMLParagraphElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const size = useStage(stage, number)
  const { mover, waiting, drawn } = useMover(figure, stage)
  const { ref, phase } = useReveal<HTMLDivElement>({
    duration: 1600,
    ease: easeBody,
    onFrame: (p) => setAngle(start + (latest - start) * p),
    replay: `${start}-${latest}`,
    ready: !waiting,
  })

  const { width, height } = size
  const scene = useMemo(
    () => composeMovement({ figure, movement, side, latest, first, typical, width, height, number: { width: size.numberWidth, height: size.numberHeight } }),
    [figure, movement, side, latest, first, typical, width, height, size.numberWidth, size.numberHeight],
  )
  // Without the live figure nothing moves: the still picture belongs to the latest measurement.
  const reading = mover || waiting ? angle : latest
  const shown = clampDegrees(movement, reading)
  const moving = phase === 'running'
  useLayoutEffect(() => {
    const surface = canvas.current
    const target = mover && surface?.getContext('2d')
    if (!surface || !target) return
    const dots = Math.min(2, window.devicePixelRatio || 1)
    const [w, h] = [Math.round(width * dots), Math.round(height * dots)]
    if (surface.width !== w || surface.height !== h) Object.assign(surface, { width: w, height: h })
    mover.draw(target, { movement, side, degrees: shown, window: scene.window, sharp: !moving })
  }, [mover, drawn, movement, side, shown, scene, width, height, moving])

  const now = scene.at(shown)
  const reach = Math.max(clampDegrees(movement, typical), clampDegrees(movement, latest), clampDegrees(movement, start))
  const open = Math.max(0.5, shown)
  const swept = now.arc(0, open)
  const still = mover || waiting ? null : movementStill(figure, movement, side, latest)
  const spoken = `${label}: ${latest} degrees${first === undefined || first === latest ? '' : `, first ${first} degrees`}. Typical range reaches ${typical} degrees.${caption ? ` ${caption}.` : ''}`
  const { left, right, top, bottom } = scene.window
  const [ends, began] = [now.arc(reach, reach)[0] ?? now.light, now.arc(0, 0)[0] ?? now.light]
  // Seen from above, the arc lies around the body and passes in front of it; otherwise it opens behind.
  const level = scene.flat < 1
  const circle = { gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, gradientTransform: `translate(${now.joint[0]} ${now.joint[1]}) scale(1 ${scene.flat})` } as const
  const arc = (
    <>
      <path d={`${path(swept)}L${now.joint[0]} ${now.joint[1]}Z`} fill={`url(#${id}-sweep)`} />
      <path className="movement__road" d={path(now.arc(0, reach))} />
      <path d={`${path([...now.arc(0, open, GLOW), ...now.arc(open, 0, -GLOW)])}Z`} fill={`url(#${id}-glow)`} />
      <path className="movement__band" stroke={`url(#${id}-band)`} d={path(swept)} />
    </>
  )

  return (
    <div ref={ref} className={clsx('movement', className)} data-phase={phase} data-figure={mover ? 'live' : waiting ? 'waiting' : 'still'} role="img" tabIndex={0} aria-label={spoken}>
      <div ref={stage} className="movement__stage" data-corner={scene.corner} aria-hidden="true">
        <svg width={width} height={height}>
          <defs>
            <linearGradient id={`${id}-band`} gradientUnits="userSpaceOnUse" x1={began[0]} y1={began[1]} x2={ends[0]} y2={ends[1]}>
              <stop stopColor="var(--violet)" />
              <stop offset="0.5" stopColor="var(--sky)" />
              <stop offset="1" stopColor="var(--aqua)" />
            </linearGradient>
            <radialGradient id={`${id}-sweep`} {...circle} r={scene.radius}>
              <stop offset={level ? 0.5 : 0.2} stopColor="#6fa8ff" stopOpacity="0" />
              <stop offset="1" stopColor="#5ef0d6" stopOpacity="0.26" />
            </radialGradient>
            <radialGradient id={`${id}-glow`} {...circle} r={scene.radius + GLOW}>
              <stop offset={(scene.radius - GLOW) / (scene.radius + GLOW)} stopColor="#6fb9f5" stopOpacity="0" />
              <stop offset={scene.radius / (scene.radius + GLOW)} stopColor="#6fb9f5" stopOpacity="0.42" />
              <stop offset="1" stopColor="#6fb9f5" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${id}-light`}>
              <stop offset="0.3" stopColor="#c9fff5" stopOpacity="0.95" />
              <stop offset="0.5" stopColor="#5ef0d6" stopOpacity="0.42" />
              <stop offset="1" stopColor="#5ef0d6" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${id}-ground`}>
              <stop offset="0" stopColor="#060816" stopOpacity="0.62" />
              <stop offset="0.55" stopColor="#060816" stopOpacity="0.3" />
              <stop offset="1" stopColor="#060816" stopOpacity="0" />
            </radialGradient>
          </defs>
          {scene.ground === null ? null : <ellipse cx={(-left / (right - left)) * width + 6} cy={scene.ground - 5} rx={width * 0.2} ry={12} fill={`url(#${id}-ground)`} />}
          {level ? null : arc}
        </svg>
        <canvas ref={canvas} className="movement__figure" data-cropped={scene.ground === null || undefined} data-cut={scene.cut} />
        {still ? (
          <div className="movement__figure" data-cropped={scene.ground === null || undefined} data-cut={scene.cut}>
            <img
              src={still.src}
              alt=""
              style={{
                left: ((still.left - left) / (right - left)) * width,
                top: ((top - still.top) / (top - bottom)) * height,
                width: ((still.right - still.left) / (right - left)) * width,
              }}
            />
          </div>
        ) : null}
        <svg width={width} height={height}>
          {level ? arc : null}
          <g transform={`translate(${now.drift[0].toFixed(1)} ${now.drift[1].toFixed(1)})`} className="movement__marks">
            {scene.marks.map(({ key, text, box, at, line }) => (
              <g key={key}>
                {line.length ? <path d={path(line)} /> : null}
                <circle cx={at[0]} cy={at[1]} r="3.5" />
                <text x={box.x + box.w / 2} y={box.y + box.h / 2} dy="0.35em" fontSize={LABEL}>
                  {text}
                </text>
              </g>
            ))}
          </g>
          <circle cx={now.light[0]} cy={now.light[1]} r="18" fill={`url(#${id}-light)`} />
          <circle className="movement__light" cx={now.light[0]} cy={now.light[1]} r="5.5" />
        </svg>
        <p ref={number} className="movement__degrees anumber">
          <span className="anumber__room">{Math.max(start, latest)}°</span>
          <span className="anumber__live">{Math.round(reading)}°</span>
        </p>
      </div>
      {caption ? (
        <p className="movement__caption" aria-hidden="true">
          {caption}
        </p>
      ) : null}
    </div>
  )
}

/** The picture's size and the number's, kept current; the fallbacks stand in until they are measured (and in tests). */
function useStage(stage: React.RefObject<HTMLDivElement | null>, number: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 320, height: 340, numberWidth: 110, numberHeight: 62 })
  useLayoutEffect(() => {
    const [box, words] = [stage.current, number.current]
    if (!box || !words) return
    const measure = () => {
      const next = { width: box.clientWidth, height: box.clientHeight, numberWidth: words.offsetWidth, numberHeight: words.offsetHeight }
      if (next.width < 1 || next.height < 1) return
      setSize((known) => (Object.entries(next).every(([key, value]) => known[key as keyof typeof next] === value) ? known : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    observer.observe(words)
    return () => observer.disconnect()
  }, [stage, number])
  return size
}

/** Fetches the live figure shortly before the picture comes into view. `waiting` ends when it is there, or will not be soon. */
function useMover(figure: BodyFigure, stage: React.RefObject<Element | null>) {
  const [state, setState] = useState<{ figure: BodyFigure; mover: Mover | null; settled: boolean; drawn: number }>({ figure, mover: null, settled: false, drawn: 0 })
  useEffect(() => {
    let disposed = false
    let own: Mover | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const settle = (mover: Mover | null) => !disposed && setState((was) => ({ figure, mover, settled: true, drawn: was.drawn + 1 }))
    const load = () => {
      timer = setTimeout(() => settle(null), PATIENCE)
      import('@/features/body/mover')
        .then(({ createMover }) => createMover(figure, (available) => settle(available ? own : null)))
        .then((mover) => {
          own = mover
          if (disposed) mover.release()
          // Opened while the graphics are away: the still picture stays until they return.
          else settle(mover.available() ? mover : null)
        })
        // No WebGL or no model: the still picture stays.
        .catch(() => settle(null))
        .finally(() => clearTimeout(timer))
    }
    let observer: IntersectionObserver | undefined
    if (typeof IntersectionObserver === 'undefined') load()
    else if (stage.current) {
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return
          observer?.disconnect()
          load()
        },
        { rootMargin: '500px' },
      )
      observer.observe(stage.current)
    }
    return () => {
      disposed = true
      observer?.disconnect()
      clearTimeout(timer)
      own?.release()
    }
  }, [figure, stage])
  const current = state.figure === figure ? state : null
  return { mover: current?.mover ?? null, waiting: !current?.settled, drawn: state.drawn }
}
