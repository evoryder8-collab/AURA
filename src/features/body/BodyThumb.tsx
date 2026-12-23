import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import { painRamp } from '@/components/ui/pain'
import type { AreaKey, BodyFigure } from '@/domain/care'
import { anchorFor, anchorVisible, type FigureFace } from './anchors'
import { bodyPicture, useBodyViews } from './views'
import './body-thumb.css'

/**
 * A small, still preview of the client's figure: the app-lit picture plus a glowing, numbered point per area.
 * Cheap enough for lists and phones; Session Mode uses the live figure.
 */
export function BodyThumb({
  figure,
  face,
  markers,
  label,
  className,
}: {
  /** The client's recorded figure. */
  figure: BodyFigure
  face: FigureFace
  markers: ReadonlyArray<{ area: AreaKey; pain: number }>
  label: string
  className?: string
}) {
  const frame = useBodyViews(figure)?.[face]
  return (
    <figure className={clsx('body-thumb', className)} data-figure={figure} aria-label={label}>
      <img src={bodyPicture(figure, `${face}.webp`)} alt="" draggable={false} />
      {frame
        ? markers.map((marker) => {
            const anchor = anchorFor(figure, marker.area)
            if (!anchor) return null
            const [x, y] = anchor.position
            const left = ((x - frame.left) / (frame.right - frame.left)) * 100
            const top = ((frame.top - y) / (frame.top - frame.bottom)) * 100
            return (
              <span
                key={marker.area}
                className={clsx('body-thumb__dot', !anchorVisible(anchor, face) && 'is-hidden-side')}
                style={{ left: `${left}%`, top: `${top}%`, '--pain': painRamp(marker.pain) } as CSSProperties}
                aria-hidden="true"
              >
                {Math.round(marker.pain)}
              </span>
            )
          })
        : null}
    </figure>
  )
}
