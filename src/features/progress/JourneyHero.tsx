import { Check } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { JourneyCurve, ReplayButton, type JourneyVisit } from '@/components/charts'
import { Card } from '@/components/design-system/Card'
import { painColor, painWord } from '@/components/ui/pain'
import type { AreaKey, BodyFigure } from '@/domain/care'
import { BodyStage } from '@/features/body/BodyStage'
import { anchorFor, anchorVisible } from '@/features/body/anchors'
import { useBodyViews } from '@/features/body/views'
import { fmtDay } from '@/lib/formatting/time'
import { Headline } from './Answers'
import type { PainPoint, TimeWindow } from './model'
import { entryWhen, type Answer, type SideGroup } from './story'

export type Story = SideGroup & {
  /** Every entry inside the range. */
  readonly points: readonly PainPoint[]
  /** The newest entry of all, in or out of the range. */
  readonly latest: PainPoint
}

/**
 * The journey: one instrument with two faces. The body and the curve share one moment, so while the light
 * runs along the curve the client's own figure warms and cools with it, and a finger on the curve moves both.
 */
export function JourneyHero({
  Heading,
  headingId,
  answer,
  stories,
  story,
  onStory,
  controls,
  window,
  now,
  visits,
  figure,
  describe,
}: {
  Heading: 'h1' | 'h2'
  headingId: string
  answer: Answer
  stories: readonly Story[]
  story: Story
  onStory: (key: AreaKey) => void
  controls: ReactNode
  window: TimeWindow
  now: number
  visits: readonly JourneyVisit[]
  figure: BodyFigure
  /** Who recorded an entry and when: "You logged this at home". */
  describe: (point: PainPoint) => string
}) {
  const { points, latest } = story
  // The entry under a finger, or under the light of a replay, by its time.
  const [cursor, setCursor] = useState<number | null>(null)
  /** The level under the light of the entrance, in fifths of a point: finer than an eye or the body's own easing can tell. */
  const [level, setLevel] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const ready = useFigureReady(figure)

  const entries = useMemo(
    () => points.map((point) => ({ id: point.key, at: point.at, value: point.pain, source: describe(point).replace(/^You\b/, 'you'), note: Boolean(point.note) })),
    [points, describe],
  )
  const onTravel = useCallback((value: number | null) => setLevel(value === null ? null : Math.round(value * 5) / 5), [])
  const stop = useCallback(() => {
    setPlaying(false)
    setCursor(null)
    setLevel(null)
  }, [])

  const choose = (key: AreaKey) => {
    stop()
    onStory(key)
  }

  const read = (cursor === null ? undefined : points.findLast((point) => point.at === cursor)) ?? latest
  // The skin eases from score to score, and its number is always the one the curve shows.
  const known = points.length > 0
  const pain = known && cursor === null ? (level ?? read.pain) : read.pain

  return (
    <Card as="section" tone="hero" className="journey-hero" aria-labelledby={headingId}>
      <Figure figure={figure} areas={story.areas} label={story.label} pain={pain} spoken={read.pain} muted={!known} />
      <div className="journey-hero__head">
        <Heading id={headingId} className="journey-hero__answer">
          <Headline text={answer.headline} />
        </Heading>
        {answer.detail ? <p className="journey-hero__detail">{answer.detail}</p> : null}
      </div>
      <div className="journey-hero__bar">
        {stories.length > 1 ? <Areas stories={stories} chosen={story.key} onChoose={choose} /> : null}
        {controls}
        {points.length > 1 ? <ReplayButton text label="Play again" playing={playing} onToggle={() => (playing ? stop() : setPlaying(true))} /> : null}
      </div>
      {known ? (
        <div className="journey-hero__curve">
          <JourneyCurve
            label={`${story.label}, pain from 0 to 10`}
            entries={entries}
            visits={visits}
            from={window.from}
            to={window.to}
            now={now}
            cursor={cursor}
            onCursor={setCursor}
            onTravel={onTravel}
            playing={playing}
            onPlayEnd={stop}
            drawMs={2600}
            ready={ready}
          />
          <Entry points={points} read={read} latest={latest} now={now} describe={describe} />
        </div>
      ) : null}
    </Card>
  )
}

/** Holds the first drawing until the figure can follow it, but never for long. */
function useFigureReady(figure: BodyFigure) {
  const [ready, setReady] = useState<BodyFigure | null>(null)
  useEffect(() => {
    let live = true
    const go = () => live && setReady(figure)
    const patience = setTimeout(go, 1600)
    import('@/features/body/model').then(({ loadBodyModel }) => loadBodyModel(figure)).then(go, go)
    return () => {
      live = false
      clearTimeout(patience)
    }
  }, [figure])
  return ready === figure
}

export function Figure({
  figure,
  areas = [],
  label,
  pain = 0,
  spoken,
  muted,
}: {
  figure: BodyFigure
  areas?: readonly AreaKey[]
  label?: string
  pain?: number
  /** The recorded score, whole, for screen readers. */
  spoken?: number
  muted?: boolean
}) {
  const tall = useBodyViews(figure)?.size.height ?? 1.72
  const anchors = areas.flatMap((area) => anchorFor(figure, area) ?? [])
  const face = anchors.some((anchor) => !anchorVisible(anchor, 'front')) ? 'back' : 'front'
  const height = anchors.reduce((sum, anchor) => sum + anchor.position[1], 0) / Math.max(1, anchors.length)
  const markers = areas.map((area) => ({ area, pain, label: label ?? '', tone: muted ? ('muted' as const) : ('default' as const) }))
  return (
    <div className="journey-hero__figure" style={{ '--focus': anchors.length > 0 ? 1 - height / tall : 0.34 } as CSSProperties}>
      <BodyStage
        figure={figure}
        face={face}
        variant="compact"
        callouts={false}
        showSides={false}
        markers={markers}
        label={label && spoken !== undefined ? `Body figure from the ${face}. ${label}: ${spoken} out of 10, ${painWord(spoken).toLowerCase()}.` : 'Body figure from the front, nothing recorded.'}
      />
    </div>
  )
}

/** One big chip per area, with its latest score. */
function Areas({ stories, chosen, onChoose }: { stories: readonly Story[]; chosen: AreaKey; onChoose: (key: AreaKey) => void }) {
  return (
    <div className="journey-hero__areas" role="group" aria-label="Body area">
      {stories.map(({ key, label, latest }) => (
        <button key={key} type="button" className="journey-area" aria-pressed={key === chosen} aria-label={`${label}, latest ${latest.pain} out of 10`} onClick={() => onChoose(key)}>
          {label}
          <b style={{ background: painColor(latest.pain) }}>{latest.pain}</b>
        </button>
      ))}
    </div>
  )
}

/**
 * The entry being read, in one calm place. The entry with the most to say holds the room, unseen, so the page
 * never moves under a finger and no note is ever cut short.
 */
function Entry({ points, read, latest, now, describe }: { points: readonly PainPoint[]; read: PainPoint; latest: PainPoint; now: number; describe: (point: PainPoint) => string }) {
  const weight = (point: PainPoint) => (point.note?.length ?? 0) + (point.confirmations.length > 0 ? 60 : 0)
  const longest = points.reduce((most, point) => (weight(point) > weight(most) ? point : most), read)
  return (
    <div className="journey-entry">
      {[read, ...(longest === read ? [] : [longest])].map((point) => (
        <div key={point === read ? 'read' : 'room'} className={point === read ? undefined : 'journey-entry__room'}>
          {/* A single entry is already told in full where the curve will be. */}
          {points.length > 1 ? (
            <p>
              <strong>{entryWhen(point.at, point === latest, now)}</strong> <span>{describe(point)}</span>
            </p>
          ) : null}
          {point.note ? <blockquote>“{point.note}”</blockquote> : null}
          {point.confirmations.length > 0 ? (
            <p className="journey-entry__confirmed">
              <Check size={16} strokeWidth={2.6} aria-hidden="true" /> Confirmed as still accurate on {fmtDay(point.confirmations.at(-1)?.at ?? point.at)}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  )
}
