import { clsx } from 'clsx'
import { memo, useId, useState } from 'react'
import type { AnatomicalSide, RomMovement } from '@/domain/care'
import { FRAME, layer, pose, type Shape } from './figure'
import { easeBody, useReveal } from './motion'
import './charts.css'
import './number.css'
import './movement.css'

const DEFAULT_SIDE = { neck_rotation: 'right', shoulder_external_rotation: 'right', shoulder_flexion: 'right', shoulder_abduction: 'left', trunk_flexion: 'right' } as const

/**
 * How far someone can move, drawn as the movement itself. The figure moves from the first
 * measurement to the latest, the arc opens with it, and a mark shows the typical range.
 */
export function MovementArc({
  movement,
  side = 'centre',
  label,
  latest,
  first,
  typical,
  caption,
  className,
}: {
  movement: RomMovement
  /** The person's own left or right. Seen from the front, their left is on the right of the picture. */
  side?: AnatomicalSide
  /** "Turning the head to the left". */
  label: string
  latest: number
  first?: number | undefined
  typical: number
  /** One line under the figures: "8 degrees less than at first". */
  caption?: string | undefined
  className?: string
}) {
  const id = useId().replace(/[^\w-]/g, '')
  const start = first ?? 0
  const [angle, setAngle] = useState(latest)
  const { ref, phase } = useReveal<HTMLDivElement>({
    duration: 1500,
    ease: easeBody,
    onFrame: (p) => setAngle(start + (latest - start) * p),
    replay: `${start}-${latest}`,
  })
  const scene = pose(movement, angle)
  const [left, top, wide] = scene.box
  const high = wide * FRAME
  const mirrored = side !== 'centre' && side !== DEFAULT_SIDE[movement]
  const point = (degrees: number, radius: number) => {
    const turned = ((scene.zero + scene.turn * degrees) * Math.PI) / 180
    return [scene.pivot[0] + Math.sin(turned) * radius, scene.pivot[1] - Math.cos(turned) * radius] as const
  }
  const arc = (from: number, to: number, radius = scene.radius) => {
    const [a, b] = [point(from, radius), point(to, radius)]
    return `M${a[0].toFixed(1)} ${a[1].toFixed(1)}A${radius} ${radius} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${scene.turn === 1 ? 1 : 0} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`
  }
  const head = point(angle, scene.radius)
  const ghost = point(start, scene.radius)
  const [markIn, markOut] = [point(typical, scene.radius - 9), point(typical, scene.radius + 9)]
  const spoken = `${label}: ${latest} degrees${first === undefined || first === latest ? '' : `, first ${first} degrees`}. Typical range reaches ${typical} degrees.${caption ? ` ${caption}.` : ''}`

  return (
    <div ref={ref} className={clsx('movement', className)} data-phase={phase} role="img" tabIndex={0} aria-label={spoken}>
      <svg viewBox={`${left} ${top} ${wide} ${high}`} aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-fade`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0.78" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id={`${id}-mask`} maskUnits="userSpaceOnUse" x={left} y={top} width={wide} height={high}>
            <rect x={left} y={top} width={wide} height={high} fill={movement === 'trunk_flexion' ? '#fff' : `url(#${id}-fade)`} />
          </mask>
          <radialGradient id={`${id}-sweep`} gradientUnits="userSpaceOnUse" cx={scene.pivot[0]} cy={scene.pivot[1]} r={scene.radius}>
            <stop offset="0.1" stopColor="#6fa8ff" stopOpacity="0" />
            <stop offset="1" stopColor="#5ef0d6" stopOpacity="0.3" />
          </radialGradient>
        </defs>
        <g transform={mirrored ? `translate(${left * 2 + wide} 0) scale(-1 1)` : undefined}>
          <path className="movement__road" d={arc(0, Math.max(typical, latest, start))} />
          <path d={`${arc(0, Math.max(0.5, angle))}L${scene.pivot[0]} ${scene.pivot[1]}Z`} fill={`url(#${id}-sweep)`} />
          <g mask={`url(#${id}-mask)`}>
            {scene.shapes.map((shape) => (
              <Part key={shape.key} shape={shape} />
            ))}
          </g>
          <path className="movement__glow" d={arc(0, Math.max(0.5, angle))} />
          <path className="movement__arc" d={arc(0, Math.max(0.5, angle))} />
          <line className="movement__typical" x1={markIn[0]} y1={markIn[1]} x2={markOut[0]} y2={markOut[1]} />
          {first !== undefined && first !== latest ? <circle className="movement__first" cx={ghost[0]} cy={ghost[1]} r="5" /> : null}
          <circle className="movement__halo" cx={head[0]} cy={head[1]} r="17" />
          <circle className="movement__head" cx={head[0]} cy={head[1]} r="9" />
        </g>
      </svg>
      <div className="movement__facts" aria-hidden="true">
        <p className="movement__degrees anumber">
          <span className="anumber__room">{Math.max(start, latest)}°</span>
          <span className="anumber__live">{Math.round(angle)}°</span>
        </p>
        <ul>
          {first !== undefined && first !== latest ? (
            <li>
              <i className="movement__key movement__key--first" />
              First {first}°
            </li>
          ) : null}
          <li>
            <i className="movement__key movement__key--typical" />
            Typical {typical}°
          </li>
        </ul>
      </div>
      {caption ? (
        <p className="movement__caption" aria-hidden="true">
          {caption}
        </p>
      ) : null}
    </div>
  )
}

const LAYERS = Array.from({ length: 11 }, (_, index) => 0.92 - index * 0.072)

/** Soft light from the upper left, modelled with shrinking layers. Parts that stand still are drawn once. */
const Part = memo(
  function Part({ shape }: { shape: Shape }) {
    return (
      <g className={`movement__part movement__part--${shape.tone}`}>
        <path d={layer(shape, 1)} />
        {LAYERS.map((size) => (
          <path key={size} className="movement__lit" d={layer(shape, size)} />
        ))}
      </g>
    )
  },
  (before, after) => layer(before.shape, 1) === layer(after.shape, 1),
)
