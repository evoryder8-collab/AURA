import { clsx } from 'clsx'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { painRamp } from '@/components/ui/pain'
import type { AreaKey, BodyFigure, TableRotation } from '@/domain/care'
import { anchorFor, anchorVisible, type BodyAnchor, type FigureFace } from './anchors'
import { clearOfLabels, easeApart, labelsCollide, layoutLabels, type PlacedLabel } from './layout'
import { projectFigure, type Room } from './projection'
import type { BodyRuntime } from './runtime'
import { bodyPicture, useBodyViews } from './views'
import './body-stage.css'

export type BodyMarker = {
  readonly area: AreaKey
  /** 0 to 10. May be a fraction while a curve is scrubbed: the heat follows it, the number shown stays whole. */
  readonly pain: number
  /** Short visible label, e.g. "Left shoulder". */
  readonly label: string
  /** Extra line under the label, e.g. "Yesterday · not yet confirmed". */
  readonly detail?: string
  readonly tone?: 'default' | 'muted' | 'selected'
  /** Shown instead of the number while no score has been chosen, e.g. "–". */
  readonly scoreLabel?: string
}

type Variant = 'session' | 'picker' | 'compact'

type Props = {
  /** The client's recorded figure: which body stands on the stage. */
  figure: BodyFigure
  /** Which side of the client faces the viewer: face up on the table shows the front. */
  face: FigureFace
  /** Head direction on screen, in quarter turns clockwise from "head up". */
  rotation?: TableRotation
  markers: readonly BodyMarker[]
  variant?: Variant
  onPick?: ((anchor: BodyAnchor) => void) | undefined
  /** Accessible description of what the figure shows. */
  label: string
  showSides?: boolean
  /**
   * False when the areas are listed beside the figure: each point then carries its score instead of a label.
   * The stage does the same by itself where labels would lie over each other.
   */
  callouts?: boolean
  className?: string
}

/** Least distance between two score discs, in px: the wider of their solid parts plus a hair. */
const SCORE_GAP = 28

/** Session Mode keeps the head clear of the "head of table" mark; the picker keeps the feet clear of the Front/Back switch. */
const ROOM: Record<Variant, Room> = {
  session: { head: 44, foot: 14, side: 12 },
  picker: { head: 16, foot: 64, side: 12 },
  compact: { head: 10, foot: 10, side: 8 },
}

/**
 * The AURA body: the client's own figure, lit like a studio photograph, with pain glowing in the skin.
 * Rendering lives in ./runtime (three.js, loaded on demand); this component owns layout, labels and
 * accessibility. A still picture of the same figure stands in until WebGL is ready, and for good without it.
 */
export function BodyStage({
  figure,
  face,
  rotation = 0,
  markers,
  variant = 'session',
  onPick,
  label,
  showSides = true,
  callouts = true,
  className,
}: Props) {
  const hostRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const markersLayerRef = useRef<HTMLDivElement>(null)
  const runtimeRef = useRef<BodyRuntime | null>(null)
  const onPickRef = useRef(onPick)
  useEffect(() => {
    onPickRef.current = onPick
  }, [onPick])

  const room = ROOM[variant]
  const views = useBodyViews(figure)
  const [stage, setStage] = useState<{ width: number; height: number } | null>(null)
  const [live, setLive] = useState<{ figure: BodyFigure; ready: boolean } | null>(null)
  const [turning, setTurning] = useState(false)
  const [labelSizes, setLabelSizes] = useState<Record<string, { width: number; height: number }>>({})
  const ready = live?.figure === figure && live.ready

  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return
    const measure = () => {
      const { width, height } = host.getBoundingClientRect()
      if (width > 1 && height > 1) setStage((current) => (current?.width === width && current.height === height ? current : { width, height }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let disposed = false
    let runtime: BodyRuntime | null = null
    import('./runtime')
      .then(async ({ createBodyRuntime }) => {
        if (disposed) return
        runtime = await createBodyRuntime(canvas, {
          figure,
          room,
          draggable: variant !== 'session',
          pickable: () => Boolean(onPickRef.current),
          onPick: (anchor) => onPickRef.current?.(anchor),
          onTurning: (value) => !disposed && setTurning(value),
          onContext: (available) => !disposed && setLive({ figure, ready: available }),
        })
        if (disposed) {
          runtime.dispose()
          return
        }
        runtimeRef.current = runtime
        setLive({ figure, ready: runtime.available() })
      })
      .catch(() => {
        // No WebGL or no model: the picture stays.
      })
    return () => {
      disposed = true
      runtime?.dispose()
      runtimeRef.current = null
      setTurning(false)
    }
  }, [figure, room, variant])

  const markerKey = markers.map((marker) => `${marker.area}:${marker.pain}:${marker.tone ?? ''}`).join('|')
  useLayoutEffect(() => {
    if (!ready) return
    runtimeRef.current?.update({ face, rotation, markers: markers.map(({ area, pain, tone = 'default' }) => ({ area, pain, tone })) })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- markerKey stands for every marker change the figure shows
  }, [face, rotation, markerKey, ready])

  const projected = useMemo(
    () =>
      views && stage ? projectFigure({ figure, views, face, rotation, ...stage, room, areas: markers.map((marker) => marker.area) }) : null,
    [face, figure, markers, room, rotation, stage, views],
  )

  const placed = useMemo<Array<PlacedLabel & { data: BodyMarker; visible: boolean }>>(() => {
    if (!projected) return []
    const items = markers.flatMap((marker) => {
      const point = projected.markers.find((item) => item.area === marker.area)
      return point ? [{ marker, point }] : []
    })
    const compact = variant === 'compact'
    const horizontal = Math.abs(projected.axis.x) > 0.5
    const layout = layoutLabels({
      markers: items.map(({ marker, point }) => ({ id: marker.area, x: point.x, y: point.y })),
      center: projected.center,
      axis: projected.axis,
      offset: compact
        ? Math.min(projected.width, projected.height) * 0.3
        : horizontal
          ? // Lying across the stage, the hands reach where a label would stand: it goes past them.
            Math.max(projected.height * 0.3, projected.reach + Math.max(0, ...Object.values(labelSizes).map((size) => size.height)) / 2 + 8)
          : projected.width * (variant === 'picker' ? 0.35 : 0.31),
      gap: horizontal ? (compact ? 130 : variant === 'session' ? 250 : 220) : compact ? 30 : variant === 'session' ? 76 : 64,
      bounds: {
        width: projected.width,
        height: projected.height,
        marginX: compact ? 70 : variant === 'session' ? 140 : projected.width < 480 ? 66 : 115,
        marginY: compact ? 22 : variant === 'session' ? 44 : 34,
      },
      sizes: labelSizes,
    })
    return layout.flatMap((item) => {
      const entry = items.find(({ marker }) => marker.area === item.id)
      return entry ? [{ ...item, data: entry.marker, visible: entry.point.visible }] : []
    })
  }, [labelSizes, markers, projected, variant])

  const labelled = callouts && !labelsCollide(placed, labelSizes)
  const dots = labelled ? placed.map((item) => item.marker) : easeApart(placed.map((item) => item.marker), SCORE_GAP)

  // Labels differ in width ("Knee" vs "Right hand and wrist"); measure them so each stays inside the stage.
  useLayoutEffect(() => {
    const layer = markersLayerRef.current
    if (!layer) return
    const next: Record<string, { width: number; height: number }> = {}
    layer.querySelectorAll<HTMLElement>('.body-label').forEach((element) => {
      const area = element.dataset.area
      if (area) next[area] = { width: element.offsetWidth, height: element.offsetHeight }
    })
    setLabelSizes((current) => {
      const keys = Object.keys(next)
      const same =
        keys.length === Object.keys(current).length &&
        keys.every((key) => current[key]?.width === next[key]?.width && current[key]?.height === next[key]?.height)
      return same ? current : next
    })
  }, [placed])

  const sideLabels = useMemo(() => {
    if (!projected || !showSides) return null
    const reach = Math.min(projected.width, projected.height) * (variant === 'compact' ? 0.42 : 0.44)
    const labels = (labelled ? placed : []).flatMap((item) => {
      const size = labelSizes[item.id]
      return size ? [{ ...item.label, ...size }] : []
    })
    const at = (direction: 1 | -1) =>
      clearOfLabels(
        {
          x: projected.center.x + projected.leftDirection.x * reach * direction,
          y: projected.center.y + projected.leftDirection.y * reach * direction,
        },
        projected.axis,
        labels,
        projected,
      )
    return { left: at(1), right: at(-1) }
  }, [labelSizes, labelled, placed, projected, showSides, variant])

  return (
    <figure
      ref={hostRef}
      className={clsx('body-stage', `body-stage--${variant}`, ready && 'is-ready', turning && 'is-turning', className)}
      data-figure={figure}
      aria-label={label}
    >
      <div className="body-stage__pool" aria-hidden="true" />
      {projected ? (
        <img
          className="body-stage__picture"
          src={bodyPicture(figure, `${face}.webp`)}
          alt=""
          draggable={false}
          style={{
            left: projected.image.x,
            top: projected.image.y,
            width: projected.image.width,
            height: projected.image.height,
            transform: `translate(-50%, -50%) rotate(${projected.image.angle}deg)`,
          }}
        />
      ) : null}
      <canvas ref={canvasRef} className={clsx('body-stage__canvas', onPick && 'is-pickable')} aria-hidden="true" />

      {sideLabels ? (
        <div className="body-stage__sides" aria-hidden="true">
          <span style={{ left: sideLabels.left.x, top: sideLabels.left.y }}>L</span>
          <span style={{ left: sideLabels.right.x, top: sideLabels.right.y }}>R</span>
        </div>
      ) : null}

      {projected && labelled ? (
        <svg className="body-stage__leaders" width={projected.width} height={projected.height} aria-hidden="true">
          {placed.map((item) => (
            <line
              key={item.id}
              x1={item.marker.x}
              y1={item.marker.y}
              x2={item.label.x}
              y2={item.label.y}
              className={clsx(!item.visible && 'is-hidden-side')}
            />
          ))}
        </svg>
      ) : null}

      <div ref={markersLayerRef} className="body-stage__markers" aria-hidden="true">
        {placed.map((item, index) => (
          <span
            key={`dot-${item.id}`}
            data-area={item.id}
            className={clsx(
              'body-dot',
              !labelled && 'body-dot--score num',
              !item.visible && 'is-hidden-side',
              item.data.tone && `is-${item.data.tone}`,
            )}
            style={{ left: dots[index]?.x, top: dots[index]?.y, '--pain': painRamp(item.data.pain) } as CSSProperties}
          >
            {labelled ? null : (item.data.scoreLabel ?? Math.round(item.data.pain))}
          </span>
        ))}
        {(callouts ? placed : []).map((item) => (
          <span
            key={`label-${item.id}`}
            data-area={item.id}
            className={clsx('body-label', !labelled && 'is-measured-only', !item.visible && 'is-hidden-side', item.data.tone && `is-${item.data.tone}`)}
            style={{ left: item.label.x, top: item.label.y, '--pain': painRamp(item.data.pain) } as CSSProperties}
          >
            <b className="num">{item.data.scoreLabel ?? Math.round(item.data.pain)}</b>
            <span className="body-label__text">
              <span>{item.data.label}</span>
              {!item.visible ? <em>{face === 'front' ? 'on the back' : 'on the front'}</em> : null}
              {item.data.detail && variant !== 'compact' ? <small>{item.data.detail}</small> : null}
            </span>
          </span>
        ))}
      </div>

      <figcaption className="visually-hidden">
        {label}.{' '}
        {markers.length
          ? markers
              .map((marker) => {
                const anchor = anchorFor(figure, marker.area)
                const hidden = anchor ? !anchorVisible(anchor, face) : false
                return `${marker.label}, ${marker.scoreLabel ? 'no score yet' : `${Math.round(marker.pain)} out of 10`}${hidden ? `, on the ${face === 'front' ? 'back' : 'front'} of the body` : ''}${marker.detail ? `, ${marker.detail}` : ''}`
              })
              .join('; ')
          : 'No areas marked.'}
      </figcaption>
    </figure>
  )
}
