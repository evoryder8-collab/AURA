import { useState } from 'react'
import { Card } from '@/components/design-system/Card'
import {
  CometField,
  CometTracks,
  DayRibbon,
  GoalPath,
  IndexArc,
  JourneyCurve,
  LevelBars,
  MinutesGift,
  MovementArc,
  ReplayButton,
  ResponseStrip,
  Spark,
} from '@/components/charts'
import { At, Section } from './gallery-frame'
import { DAY, FIELD, GIFT, GOAL, JOURNEYS, MOVES, NOW, RESPONSES, ROWS, STIFFNESS, STORY } from './gallery-data'

export function Journeys() {
  const [playing, setPlaying] = useState(false)
  return (
    <Section id="journey" title="JourneyCurve">
      <At hero id="journey-wide">
        <div className="row row--between">
          <h3 className="title-xl">{STORY.title}</h3>
          <ReplayButton playing={playing} onToggle={() => setPlaying((value) => !value)} />
        </div>
        <JourneyCurve label="Lower back pain" entries={STORY.entries} visits={STORY.visits} now={NOW} playing={playing} onPlayEnd={() => setPlaying(false)} />
      </At>
      <At width={288} id="journey-story">
        <h3 className="title-md">{STORY.title}</h3>
        <JourneyCurve label="Lower back pain" entries={STORY.entries} visits={STORY.visits} now={NOW} />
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
        <At id="comet-story" width={288}>
          <CometTracks label="Then and now" rows={STORY.rows} />
        </At>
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
      <Section id="goal" title="GoalPath">
        <At id="goal-phone" width={170}>
          <GoalPath label="Garden for an hour" summary="Up from 2 to 8, where 10 is easy" points={GOAL} />
        </At>
        <At id="goal-wide" width={440}>
          <GoalPath label="Garden for an hour" points={GOAL} />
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
          <Spark label="With its ends" points={JOURNEYS.down!.entries} ends={['First entry', 'Today']} style={{ width: '100%', height: 150 }} />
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
            <MovementArc figure={index % 2 ? 'male' : 'female'} {...move} />
          </At>
        ))}
      </Section>
      <Section id="day" title="DayRibbon">
        <At id="day-wide">
          <DayRibbon label="Today" bookings={DAY} now={DAY[1]!.start + 25 * 60_000} onSelect={() => undefined} />
        </At>
        <At id="day-tall">
          <DayRibbon label="Today" bookings={DAY.slice(0, 4).map((item, index) => ({ ...item, detail: ['Lower back', 'Left shoulder', 'First visit', 'Neck'][index], pain: [2, 5, undefined, 1][index] }))} now={DAY[1]!.start + 25 * 60_000} onSelect={() => undefined} />
        </At>
        <At id="day-phone" width={288}>
          <DayRibbon label="Today" bookings={DAY} now={DAY[1]!.start + 25 * 60_000} onSelect={() => undefined} />
        </At>
      </Section>
      <Section id="field" title="CometField">
        <At id="field-wide">
          <CometField label="5 lower, 1 about the same, 1 higher" groups={FIELD} />
        </At>
        <At id="field-phone" width={288}>
          <CometField label="5 lower, 1 about the same, 1 higher" groups={FIELD} />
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
