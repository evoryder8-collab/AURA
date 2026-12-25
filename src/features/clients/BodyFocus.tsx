import type { CSSProperties } from 'react'
import type { BodyFigure } from '@/domain/care'
import { BodyStage, type BodyMarker } from '@/features/body/BodyStage'
import { BodyThumb } from '@/features/body/BodyThumb'
import { anchorFor } from '@/features/body/anchors'
import { useBodyViews } from '@/features/body/views'
import { framing, strongestFace } from './framing'
import './body-focus.css'

/** The client's own figure, framed close around the areas that glow. */
export function BodyFocus({
  figure,
  markers,
  label,
  live,
}: {
  figure: BodyFigure
  markers: readonly BodyMarker[]
  label: string
  /** The 3D figure; a still picture otherwise, which is all a phone needs here. */
  live: boolean
}) {
  const height = useBodyViews(figure)?.size.height
  const face = strongestFace(figure, markers)
  const { zoom, middle } = framing(markers.flatMap(({ area }) => (height ? [1 - (anchorFor(figure, area)?.position[1] ?? 0) / height] : [])))
  return (
    <div
      className="body-focus"
      data-more-above={middle * zoom > 0.55 || undefined}
      data-more-below={(1 - middle) * zoom > 0.55 || undefined}
      style={{ '--zoom': zoom, '--middle': middle } as CSSProperties}
    >
      <div className="body-focus__figure">
        {live ? (
          <BodyStage figure={figure} face={face} variant="compact" markers={markers} label={label} showSides={false} callouts={false} />
        ) : (
          <BodyThumb figure={figure} face={face} markers={markers} label={label} />
        )}
      </div>
    </div>
  )
}
