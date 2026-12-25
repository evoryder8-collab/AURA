import { clsx } from 'clsx'
import { NotebookPen } from 'lucide-react'
import { memo, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { painRamp, painWord } from '@/components/ui/pain'
import { Portrait } from '@/components/ui/Portrait'
import { fmtDay } from '@/lib/formatting/time'
import { JourneyFirst } from './JourneyFirst'
import { layoutJourney, type JourneyEntry, type JourneyLayout, type JourneyVisit } from './journey-layout'
import { easeTravel, prefersReducedMotion, usePlayback, useReveal, useWidth } from './motion'
import { scrubberProps } from './scrub'
import './journey.css'

const TAIL = 24
const NO_VISITS: readonly JourneyVisit[] = []
const outOf10 = (value: number) => `${value} out of 10`

/**
 * Pain over time, the hero chart. Height and colour say the same thing (down and cooler is less
 * pain), the levels are printed in words, and the first and latest scores are the story. A light
 * draws it once; after that only a finger, a pointer or the arrow keys move anything.
 *
 * `cursor` (a time) and `onCursor` let another view show the same moment. Set `playing` to run the
 * light through the whole period again, calling `onCursor` with each entry it reaches and
 * `onPlayEnd` at the end.
 *
 * `onTravel` gives the level under the light, a fraction between two entries, on every frame of the
 * entrance, and null once it has landed: a body map can warm and cool in step. It renders nothing by
 * itself, so keep `entries` and `visits` the same arrays while the data is.
 */
export const JourneyCurve = memo(function JourneyCurve({
  label,
  entries,
  visits = NO_VISITS,
  from,
  to,
  now,
  height,
  cursor,
  onCursor,
  playing = false,
  onPlayEnd,
  playMs = 5200,
  drawMs = 1700,
  ready = true,
  onTravel,
  className,
}: {
  /** What the chart shows, for screen readers: "Left shoulder pain over the last 6 visits". */
  label: string
  entries: readonly JourneyEntry[]
  visits?: readonly JourneyVisit[]
  /** The period shown, entries outside it left out; by default it starts and ends with what was recorded. */
  from?: number
  to?: number
  now?: number
  height?: number
  cursor?: number | null
  onCursor?: (at: number | null) => void
  playing?: boolean
  onPlayEnd?: () => void
  playMs?: number
  /** How long the entrance takes. */
  drawMs?: number
  /** False holds the entrance back, for example until the figure that follows it is there. */
  ready?: boolean
  onTravel?: ((level: number | null) => void) | undefined
  className?: string
}) {
  const id = useId().replace(/[^\w-]/g, '')
  const root = useRef<HTMLElement>(null)
  const width = useWidth(root, 360)
  const tall = height ?? (width >= 640 ? 440 : width >= 420 ? 340 : 272)
  const [openedAt] = useState(() => Date.now())
  const layout = useMemo(
    () => layoutJourney({ entries, visits, from, to, now: now ?? openedAt, width, height: tall }),
    [entries, visits, from, to, now, openedAt, width, tall],
  )
  const { box, points, runs, first, last, wide } = layout

  const [own, setOwn] = useState<number | null>(null)
  const at = cursor === undefined ? own : cursor
  const moveTo = (time: number | null) => {
    if (cursor === undefined) setOwn(time)
    onCursor?.(time)
  }
  const index = at === null || points.length === 0 ? null : nearest(points, at)
  const active = index === null ? null : (points[index] ?? null)

  const travel = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLDivElement>(null)
  const number = useRef<HTMLSpanElement>(null)
  const word = useRef<HTMLSpanElement>(null)

  /** The recorded scale, 0 to 10, at a height of the plot. */
  const levelAt = (y: number) => ((box.bottom - y) / (box.bottom - box.top)) * 10

  /** Moves the light, `distance` along the curve or over a gap, and all that follows it, straight on the elements: no React work per frame. */
  const paint = (x: number, distance: number | null, done: boolean) => {
    const element = root.current
    if (!element) return
    const y = distance === null ? null : layout.travelled(distance).y
    element.style.setProperty('--head', `${done ? width : x}px`)
    for (const lit of element.querySelectorAll<HTMLElement | SVGElement>('[data-x]')) lit.toggleAttribute('data-lit', done || Number(lit.dataset.x) <= x + 1)
    const value = y === null ? null : levelAt(y)
    if (travel.current) {
      travel.current.style.opacity = y === null || done ? '0' : '1'
      if (distance !== null) {
        travel.current.style.color = painRamp(value ?? 0)
        ;[...travel.current.children].forEach((child, step) => {
          const spark = layout.travelled(distance, Math.max(0, step - 1) * 3.5)
          ;(child as HTMLElement).style.transform = `translate(${spark.x}px, ${spark.y}px)`
        })
      }
    }
    // The figure beside the curve counts with the light until it lands on the latest score.
    if (last && number.current && word.current && readout.current && !playing) {
      const shown = done || value === null ? last.value : Math.round(value)
      number.current.textContent = String(shown)
      word.current.textContent = painWord(shown)
      readout.current.style.transform = `translateY(${done ? 0 : (y ?? last.y) - last.y}px)`
    }
  }

  const drawKey = `${points.map((point) => `${point.id}:${point.value}`).join()}|${layout.start}|${layout.end}`
  // A drawing that ends before its light has landed lets go of what followed it; a new one takes over right after.
  useLayoutEffect(() => () => onTravel?.(null), [drawKey, onTravel])
  const { ref, phase, progress } = useReveal<HTMLDivElement>({
    duration: points.length > 1 ? drawMs : 700,
    ease: easeTravel,
    replay: drawKey,
    ready,
    onFrame: (p) => {
      draw(p)
      onTravel?.(p >= 1 ? null : levelAt(layout.travelled(layout.length * p).y))
    },
  })
  const draw = (p: number) => {
    const distance = layout.length * p
    paint(p <= 0 ? -1 : layout.travelled(distance).x, distance, p >= 1)
  }
  // A resize or new data re-places the light where the entrance had got to.
  useLayoutEffect(() => {
    if (!playing) draw(progress.current)
  })

  const card = useRef<HTMLDivElement>(null)
  const beam = useRef<HTMLSpanElement>(null)
  /** Holds the reading and its beam over an x, without leaving the plot. */
  const hold = (x: number) => {
    if (!card.current || !beam.current) return
    const across = card.current.offsetWidth
    const edge = wide ? box.right + 16 : width // clear of the level words beside a wide plot
    card.current.style.transform = `translateX(${Math.max(0, Math.min(edge - across, x - across / 2))}px)`
    beam.current.style.transform = `translateX(${x}px)`
  }

  const played = useRef(0)
  usePlayback(
    playing && points.length > 0,
    points.length < 2 ? 0 : prefersReducedMotion() ? Math.min(9000, points.length * 700) : playMs,
    (t) => {
      let x = (first?.x ?? 0) + ((last?.x ?? 0) - (first?.x ?? 0)) * t
      if (prefersReducedMotion()) x = points[Math.min(points.length - 1, Math.floor(t * points.length))]?.x ?? x
      played.current = x
      const distance = layout.distanceAt(x)
      paint(x, distance, t >= 1)
      hold(x)
      // The entry closest to the light is the one being read; over a gap the last recorded one stands.
      const read = distance === null ? points.findLast((point) => point.x <= x) : points[nearest(points, x, 'x')]
      if (read) moveTo(read.at)
    },
    () => {
      moveTo(null)
      onPlayEnd?.()
    },
  )
  // The reading rides with the light during playback and stands over its entry otherwise.
  useLayoutEffect(() => {
    if (active) hold(playing ? played.current : active.x)
  })

  const scrub = (event: PointerEvent<HTMLElement>) => {
    if (points.length === 0 || playing) return
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left
    moveTo((points[nearest(points, x, 'x')] as JourneyEntry).at)
  }

  if (!first || !last) return <p className="journey journey--empty">{entries.length > 0 ? 'No entries in this period' : 'No entries yet'}</p>

  const describe = (position: number) => {
    const entry = points[position] as JourneyEntry
    return `${outOf10(entry.value)}, ${painWord(entry.value).toLowerCase()}, ${fmtDay(entry.at)}${entry.source ? `, ${entry.source}` : ''}${entry.note ? ', with a note' : ''}`
  }
  if (points.length === 1) return <JourneyFirst label={label} entry={first} spoken={describe(0)} className={className} />

  const summary = [
    `${points.length} entries from ${fmtDay(first.at)} to ${fmtDay(last.at)}. First ${outOf10(first.value)}, latest ${outOf10(last.value)}.`,
    layout.faces.length > 0 ? `${layout.faces.length} ${layout.faces.length === 1 ? 'visit' : 'visits'}: ${layout.faces.map((face) => `${fmtDay(face.at)} with ${face.name}`).join(', ')}.` : '',
    runs.slice(1).map((run, position) => `No entries between ${fmtDay(runs[position]?.points.at(-1)?.at ?? 0)} and ${fmtDay(run.points[0]?.at ?? 0)}.`).join(' '),
    layout.trailing ? `No entries since ${fmtDay(last.at)}.` : '',
  ].join(' ')

  const dense = layout.runs.some((run) => run.points.some((point, position) => position > 0 && point.x - (run.points[position - 1]?.x ?? 0) < 9)) && points.length > 24
  const lines = { d: runs.map((run) => run.path).join(''), fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  const core = wide ? 8 : 6.5
  const ramp = `url(#${id}-ramp)`
  const highest = Math.max(1, ...points.map((point) => point.value))

  return (
    <figure
      ref={root}
      className={clsx('journey', wide && 'journey--wide', className)}
      data-phase={phase}
      data-playing={playing || undefined}
      data-reading={active ? '' : undefined}
      style={{ height: tall, '--heat': painRamp(last.value) } as CSSProperties}
    >
      <div ref={ref} className="journey__sense" />
      <div className="journey__wash" aria-hidden="true" style={{ height: box.bottom, background: washOf(box.top, box.bottom) }} />

      <svg className="journey__svg" width={width} height={tall} aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-ramp`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={box.top} y2={box.bottom}>
            {STOPS.map((value) => (
              <stop key={value} offset={1 - value / 10} stopColor={painRamp(value)} />
            ))}
          </linearGradient>
          <linearGradient id={`${id}-stem`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={box.top} y2={box.bottom + 12}>
            <stop offset="0" stopColor="#dfe6ff" stopOpacity="0.04" />
            <stop offset="1" stopColor="#dfe6ff" stopOpacity="0.5" />
          </linearGradient>
        </defs>
        <line className="journey__base" x1={0} x2={width} y1={box.bottom} y2={box.bottom} />
        {layout.faces.map((face) => (
          <rect
            key={face.id}
            className="journey__stem"
            data-x={face.x}
            x={face.x - 0.75}
            width={1.5}
            y={face.top ?? box.bottom - 26}
            height={box.bottom + 6 - (face.top ?? box.bottom - 26)}
            fill={`url(#${id}-stem)`}
          />
        ))}
        <path {...lines} className="journey__under" stroke={ramp} strokeWidth={core} />
      </svg>

      {/* The bright curve sits in windows that slide open with the light: transforms only, nothing repaints. */}
      <div className="journey__window journey__window--light" aria-hidden="true">
        <svg className="journey__svg" width={width} height={tall} style={edgeFade(layout, 0)}>
          <defs>
            <linearGradient id={`${id}-fill`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={box.top} y2={box.bottom}>
              {STOPS.map((value) => (
                <stop key={value} offset={1 - value / 10} stopColor={ember(value)} stopOpacity={0.05 + 0.4 * Math.min(1, value / highest) ** 1.3} />
              ))}
            </linearGradient>
          </defs>
          <path d={runs.map((run) => run.area).join('')} fill={`url(#${id}-fill)`} />
        </svg>
        <svg className="journey__svg" width={width} height={tall} style={edgeFade(layout, 14)}>
          <defs>
            {/* The browser dithers a gradient, and a pile of them would show it: the pile is plain white, under one gradient. */}
            <mask id={`${id}-glow`} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={tall}>
              <g stroke="#fff">
                {GLOW.map((size) => (
                  <path key={size} {...lines} strokeWidth={core + size} strokeOpacity={0.036} />
                ))}
              </g>
            </mask>
          </defs>
          <rect width={width} height={tall} fill={ramp} mask={`url(#${id}-glow)`} />
        </svg>
      </div>
      <div className="journey__window" aria-hidden="true">
        <svg className="journey__svg" width={width} height={tall}>
          <path {...lines} stroke={ramp} strokeWidth={core} />
          <path {...lines} stroke="#fff" strokeOpacity={0.55} strokeWidth={core * 0.22} transform={`translate(0 ${-core * 0.22})`} />
        </svg>
      </div>

      <svg className="journey__svg journey__points" width={width} height={tall} aria-hidden="true">
        {points.map((point, position) => {
          if (position === points.length - 1) return null
          const alone = runs.some((run) => run.points.length === 1 && run.points[0]?.id === point.id)
          return (
            <circle
              key={point.id}
              className={clsx('journey__dot', alone && 'journey__dot--alone')}
              data-x={point.x}
              cx={point.x}
              cy={point.y}
              r={position === 0 || alone ? 5.5 : dense ? 1.6 : 3}
              style={{ color: painRamp(point.value) }}
            />
          )
        })}
      </svg>

      {layout.levels.map(({ word: text, x, y, clear }) => (
        <span
          key={text}
          className="journey__level"
          aria-hidden="true"
          data-now={(active && levelOf(active.value) === text) || undefined}
          data-hidden={(!active && !clear) || undefined}
          style={{ left: x, top: y }}
        >
          {text}
        </span>
      ))}

      {layout.gaps.map((gap) => (
        <span key={gap.key} className="journey__gap" aria-hidden="true" style={{ left: gap.x, top: gap.y, width: gap.width }}>
          No entries
        </span>
      ))}

      {layout.opening ? (
        <span className="journey__start" aria-hidden="true" style={{ left: layout.opening.left, top: layout.opening.top, background: painRamp(first.value) }}>
          <b>{first.value}</b>
          {layout.opening.short ? null : painWord(first.value)}
        </span>
      ) : null}

      <span className="journey__latest" aria-hidden="true" data-x={last.x} style={{ left: last.x, top: last.y }} />
      <div ref={readout} className="journey__readout" aria-hidden="true" style={{ left: layout.figure?.left, top: layout.figure?.top, width: layout.figure ? layout.figure.right - layout.figure.left : undefined }}>
        <span ref={number} className="journey__score">
          {last.value}
        </span>
        <span ref={word} className="journey__word">
          {painWord(last.value)}
        </span>
      </div>

      {layout.faces.map((face) => (
        <span key={face.id} className="journey__visit" data-x={face.x} aria-hidden="true" style={{ left: face.x, top: box.bottom + 8, '--face': `${layout.face}px` } as CSSProperties}>
          {layout.face > 0 ? <Portrait name={face.name} portrait={face.portrait} size="xs" /> : <i />}
        </span>
      ))}
      {layout.dates.map((date) => (
        <span key={date.key} className="journey__date" aria-hidden="true" style={{ left: date.left, width: date.width, top: tall - 22 }}>
          {date.text}
        </span>
      ))}

      {phase === 'running' || playing ? (
        <div ref={travel} className="journey__comet" aria-hidden="true">
          <span className="journey__glow" />
          {Array.from({ length: TAIL }, (_, step) => (
            <span key={step} style={{ '--step': step / TAIL } as CSSProperties} />
          ))}
        </div>
      ) : null}

      {active ? (
        <>
          <span ref={beam} className="journey__light" aria-hidden="true" style={{ height: box.bottom - 44 }} />
          {playing ? null : <span className="journey__spot" aria-hidden="true" style={{ transform: `translate(${active.x}px, ${active.y}px)`, color: painRamp(active.value) }} />}
          <div ref={card} className="journey__reading" aria-hidden="true">
            <b style={{ background: painRamp(active.value) }}>{active.value}</b>
            <span className="journey__reading-text">
              <strong>
                {painWord(active.value)}
                {active.note ? <NotebookPen size={15} /> : null}
              </strong>
              <span>
                {fmtDay(active.at)}
                {active.source ? <span className="journey__source">, {active.source}</span> : null}
              </span>
            </span>
          </div>
        </>
      ) : null}

      <div
        className="journey__pad"
        {...scrubberProps({ label, count: points.length, index, describe, onIndex: (next) => moveTo(next === null ? null : (points[next] as JourneyEntry).at) })}
        aria-describedby={`${id}-about`}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId)
          scrub(event)
        }}
        onPointerMove={(event) => {
          if (event.pointerType === 'mouse' || event.buttons > 0) scrub(event)
        }}
        // The finger turned out to be scrolling the page.
        onPointerCancel={() => {
          if (!playing) moveTo(null)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse' && !playing) moveTo(null)
        }}
        onBlur={() => {
          if (!playing) moveTo(null)
        }}
      />
      <figcaption id={`${id}-about`} className="visually-hidden">
        {summary}
      </figcaption>
    </figure>
  )
})

// Many faint strokes instead of a blur filter: the steps are too small to see and it is painted once.
const GLOW = Array.from({ length: 14 }, (_, index) => 2 + index * 2.3)
const STOPS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]

const levelOf = (value: number) => (value <= 0 ? 'None' : painWord(value))

function nearest(points: ReadonlyArray<{ at: number; x: number }>, value: number, key: 'at' | 'x' = 'at') {
  let best = 0
  points.forEach((point, position) => {
    if (Math.abs(point[key] - value) <= Math.abs((points[best]?.[key] ?? 0) - value)) best = position
  })
  return best
}

/** Warm air above, cool air along the floor, nothing in between. */
const washOf = (top: number, bottom: number) => {
  const level = (value: number) => `${Math.round(top + ((10 - value) / 10) * (bottom - top))}px`
  const mix = (value: number, percent: number) => `color-mix(in srgb, ${painRamp(value)} ${percent}%, transparent)`
  return `linear-gradient(180deg, transparent 0, ${mix(10, 7)} ${level(10)}, ${mix(9, 8)} ${level(8.8)}, ${mix(8, 4)} ${level(7)}, ${mix(8, 0)} ${level(4.6)}, ${mix(0, 0)} ${level(3.8)}, ${mix(0, 5)} ${level(1.8)}, ${mix(0, 14)} ${level(0)})`
}

/** The ramp's colours as embers: dim orange and yellow turn brown over indigo, so their light leans rose. */
const ember = (value: number) => `color-mix(in oklab, ${painRamp(value)}, #ff3f74 ${value >= 7 ? 25 : value <= 2 ? value * 8 : 46}%)`

/** Lets the light melt away at both ends of every run, `beyond` pixels past them, instead of stopping at a wall. */
function edgeFade({ runs }: JourneyLayout, beyond: number): CSSProperties {
  const stops = runs.flatMap((run) => {
    const left = run.points[0]?.x ?? 0
    const right = run.points.at(-1)?.x ?? 0
    const fade = Math.min(44, (right - left) / 2.5)
    return [`transparent ${left - beyond}px`, `#000 ${left + fade}px`, `#000 ${right - fade}px`, `transparent ${right + beyond}px`]
  })
  const mask = `linear-gradient(90deg, ${stops.join(', ')})`
  return { maskImage: mask, WebkitMaskImage: mask }
}
