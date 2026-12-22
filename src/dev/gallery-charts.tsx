import { useState } from 'react'
import { Button } from '@/components/design-system/Button'
import { Card } from '@/components/design-system/Card'
import {
  CometTracks,
  DayRibbon,
  IndexArc,
  JourneyCurve,
  LevelBars,
  MinutesGift,
  MovementArc,
  ResponseStrip,
  Spark,
} from '@/components/charts'
import { At, Section } from './gallery-frame'
import { DAY, GIFT, JOURNEYS, MOVES, NOW, RESPONSES, ROWS, STIFFNESS } from './gallery-data'

export function Journeys() {
  const [playing, setPlaying] = useState(false)
  const main = JOURNEYS.down!
  return (
    <Section id="journey" title="JourneyCurve">
      <At hero id="journey-wide">
        <h3 className="title-xl">Pain is down from 7 to 2</h3>
        <JourneyCurve label="Left shoulder pain" {...main} now={NOW} playing={playing} onPlayEnd={() => setPlaying(false)} />
        <Button variant="secondary" onClick={() => setPlaying((value) => !value)}>
          {playing ? 'Stop' : 'Play it again'}
        </Button>
      </At>
      {Object.entries(JOURNEYS).map(([key, { title, ...data }]) => (
        <At key={key} width={288} id={`journey-${key}`}>
          <h3 className="title-md">{title}</h3>
          <JourneyCurve label={title} {...data} now={NOW} />
        </At>
      ))}
      <At id="journey-many-wide">
        <JourneyCurve label="Forty entries" {...JOURNEYS.many!} now={NOW} />
      </At>
      <At id="journey-gap-wide">
        <JourneyCurve label="With a gap" {...JOURNEYS.gap!} now={NOW} />
      </At>
    </Section>
  )
}

export function SmallCharts() {
  return (
    <>
      <Section id="comet" title="CometTracks">
        <At id="comet-wide">
          <CometTracks label="First and latest" rows={ROWS} />
        </At>
        <At id="comet-phone" width={288}>
          <CometTracks label="First and latest" rows={ROWS} />
        </At>
      </Section>
      <Section id="response" title="ResponseStrip">
        <At id="response-phone" width={288}>
          <ResponseStrip label="How it felt the day after each visit" visits={RESPONSES.slice(0, 6)} />
        </At>
        <At id="response-many" width={288}>
          <ResponseStrip label="Fourteen visits" visits={RESPONSES} />
        </At>
        <At id="response-wide" width={460}>
          <ResponseStrip label="Wider" visits={RESPONSES.slice(0, 6)} />
        </At>
      </Section>
      <Section id="levels" title="LevelBars">
        <At id="levels-phone" width={288}>
          <LevelBars label="Stiffness by touch" points={STIFFNESS} ends={['Supple', 'Very stiff']} />
        </At>
        <At id="levels-rising" width={288}>
          <LevelBars label="Getting stiffer" points={STIFFNESS.map((point, index) => ({ ...point, value: 2 + index }))} ends={['Supple', 'Very stiff']} />
        </At>
        <At id="levels-one" width={288}>
          <LevelBars label="One measure" points={STIFFNESS.slice(0, 1)} ends={['Supple', 'Very stiff']} />
        </At>
      </Section>
      <Section id="spark" title="Spark">
        <At id="spark-all" width={440}>
          {Object.values(JOURNEYS).map(({ title, entries }) => (
            <div key={title} className="row row--between">
              <span>{title}</span>
              <Spark label={title} points={entries} />
            </div>
          ))}
          <Spark label="Full width" points={JOURNEYS.down!.entries} style={{ width: '100%', height: 90 }} />
        </At>
      </Section>
      <Section id="index" title="IndexArc">
        <At id="index-one" width={240}>
          <IndexArc label="Recovery index" value={64} first={43} caption="21 points higher than the first visit" />
        </At>
        <At width={240}>
          <IndexArc label="Recovery index" value={43} first={48} caption="5 points lower than the first visit" />
        </At>
        <At width={240}>
          <IndexArc label="Recovery index" value={100} />
        </At>
      </Section>
      <Section id="movement" title="MovementArc">
        {MOVES.map((move, index) => (
          <At key={move.label} id={`movement-${index}`} width={288}>
            <h3 className="title-md">{move.label}</h3>
            <MovementArc {...move} />
          </At>
        ))}
      </Section>
      <Section id="day" title="DayRibbon">
        <At id="day-wide">
          <DayRibbon label="Today" bookings={DAY} now={DAY[1]!.start + 25 * 60_000} onSelect={() => undefined} />
        </At>
        <At id="day-phone" width={288}>
          <DayRibbon label="Today" bookings={DAY} now={DAY[1]!.start + 25 * 60_000} onSelect={() => undefined} />
        </At>
      </Section>
      <Section id="gift" title="MinutesGift">
        <Card as="div" tone="gold" id="gift-phone" style={{ width: 340 }}>
          <MinutesGift parts={GIFT} />
        </Card>
        <Card as="div" tone="gold" style={{ width: 340 }}>
          <MinutesGift parts={GIFT.slice(1)} />
        </Card>
      </Section>
    </>
  )
}
