import type { CSSProperties } from 'react'
import { painWord } from '@/components/ui/pain'
import type { AreaKey, BodyFigure } from '@/domain/care'
import { anchorFor, anchorVisible } from '@/features/body/anchors'
import { BodyStage } from '@/features/body/BodyStage'
import { useBodyViews } from '@/features/body/views'
import './own-figure.css'

/** The client's own figure, close around the place that glows, melting into whatever surface it stands on. */
export function OwnFigure({
  figure,
  areas = [],
  label,
  pain = 0,
  className,
}: {
  figure: BodyFigure
  areas?: readonly AreaKey[]
  label?: string
  /** May be a fraction while a finger is choosing: the heat follows it. */
  pain?: number
  className?: string
}) {
  const height = useBodyViews(figure)?.size.height ?? 1.72
  const anchors = areas.flatMap((area) => anchorFor(figure, area) ?? [])
  const face = anchors.some((anchor) => !anchorVisible(anchor, 'front')) ? 'back' : 'front'
  const middle = anchors.length ? 1 - anchors.reduce((sum, anchor) => sum + anchor.position[1], 0) / anchors.length / height : 0.4
  const score = Math.round(pain)
  return (
    <div className={`own-figure ${className ?? ''}`} data-whole={anchors.length === 0 || undefined} style={{ '--focus': middle } as CSSProperties}>
      <BodyStage
        figure={figure}
        face={face}
        variant="compact"
        callouts={false}
        showSides={false}
        markers={areas.map((area) => ({ area, pain, label: label ?? '' }))}
        label={label ? `Your body from the ${face}. ${label}: ${score} out of 10, ${painWord(score).toLocaleLowerCase()}` : 'Your body from the front, nothing recorded'}
      />
    </div>
  )
}
