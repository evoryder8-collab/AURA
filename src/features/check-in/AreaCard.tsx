import { X } from 'lucide-react'
import { painWord } from '@/components/ui/pain'
import { PainChip } from '@/components/ui/PainChip'
import { Segmented } from '@/components/ui/Segmented'
import { getRegion, type ChosenSide } from '@/domain/care'
import { dayPhrase } from '@/lib/formatting/time'
import { spotLabel, type Spot } from './entry'
import { HeatScale } from './HeatScale'

const SIDE_LABEL: Record<ChosenSide, string> = { left: 'Left', right: 'Right', both: 'Both', centre: 'Centre' }

/** The place being recorded now: how strong, on which side, and what it was last time. */
export function AreaCard({
  spot,
  sides,
  previous,
  slide,
  onSlide,
  onPain,
  onSide,
  onRemove,
}: {
  spot: Spot
  sides: ReadonlyArray<{ side: ChosenSide; reason: string | undefined }>
  previous: { pain: number; observedAt: string } | undefined
  /** The strength under a moving finger. */
  slide: number | null
  onSlide: (value: number | null) => void
  onPain: (pain: number) => void
  onSide: (side: ChosenSide) => void
  onRemove: () => void
}) {
  const label = spotLabel(spot)
  const shown = slide ?? spot.pain
  const taken = [...new Set(sides.flatMap(({ reason }) => reason ?? []))]
  return (
    <article className="log-area rise">
      <header>
        <h3>{label}</h3>
        <strong aria-hidden="true">{shown === null ? '' : painWord(Math.round(shown))}</strong>
        <button type="button" className="icon-button" aria-label={`Remove ${label}`} onClick={onRemove}>
          <X size={18} aria-hidden="true" />
        </button>
        <p>{previous ? `It was ${previous.pain} ${dayPhrase(previous.observedAt)}` : 'Your first entry here'}</p>
      </header>
      <HeatScale label={`Pain in ${label}, 0 to 10`} value={spot.pain} onChange={onPain} onSlide={onSlide} last={previous?.pain} />
      {sides.length > 1 ? (
        <Segmented
          label={`Side for ${getRegion(spot.region).label}`}
          value={spot.side}
          onChange={onSide}
          options={sides.map(({ side, reason }) => ({ value: side, label: SIDE_LABEL[side], unavailable: reason }))}
        />
      ) : null}
      {taken.length ? (
        <p className="log-area__taken" aria-hidden="true">
          {taken.join('. ')}
        </p>
      ) : null}
    </article>
  )
}

/** A place already scored, one line high; it opens again on a tap. */
export function AreaRow({ spot, onOpen, onRemove }: { spot: Spot; onOpen: () => void; onRemove: () => void }) {
  const label = spotLabel(spot)
  return (
    <article className="log-row">
      <h3>{label}</h3>
      {spot.pain === null ? null : <PainChip score={spot.pain} />}
      <button type="button" className="log-row__open" onClick={onOpen}>
        <span className="visually-hidden">Change {label}</span>
      </button>
      <button type="button" className="icon-button" aria-label={`Remove ${label}`} onClick={onRemove}>
        <X size={18} aria-hidden="true" />
      </button>
    </article>
  )
}
