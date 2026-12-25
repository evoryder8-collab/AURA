import { Link } from 'react-router-dom'
import { Spark } from '@/components/charts'
import { Card } from '@/components/design-system/Card'
import type { BodyFigure } from '@/domain/care'
import { daysBetween, fmtShortDate, relativeDay } from '@/lib/formatting/time'
import { OwnFigure } from './OwnFigure'
import type { AreaStory } from '@/data/demo/selectors'
import { storyChange, storySince } from './homeStory'

/** How am I doing: the client's own body, their own change, and the way there. */
export function HomeHero({ figure, story, trying, now }: { figure: BodyFigure; story: AreaStory; trying: number | null; now: number }) {
  const { label, trend, series, areas } = story
  return (
    <Card as="section" tone="hero" className="home-hero" aria-labelledby="home-hero-title">
      <OwnFigure className="home-hero__figure" figure={figure} areas={areas} label={label} pain={trying ?? trend.latest.value} />
      <div className="home-hero__head">
        <h2 id="home-hero-title" className="home-hero__answer">
          <span>{label},</span> <span>{storyChange(story)}</span>
        </h2>
        <p className="home-hero__since">{storySince(story, now)}</p>
      </div>
      {trend.count > 1 ? (
        <div className="home-hero__curve">
          <Spark label={`${label} pain`} points={series} />
          <p aria-hidden="true">
            <span>{fmtShortDate(trend.first.at)}</span>
            <span>{daysBetween(trend.latest.at, now) > 1 ? fmtShortDate(trend.latest.at) : relativeDay(trend.latest.at, now)}</span>
          </p>
        </div>
      ) : null}
      {/* Covers the card, so the whole picture opens the page behind it. */}
      <Link className="home-hero__open" to="/client/progress">
        See my progress
      </Link>
    </Card>
  )
}

/** Nothing recorded yet: the whole figure, waiting for its first light. */
export function FirstEntryHero({ figure, checkIn, therapist }: { figure: BodyFigure; checkIn: boolean; therapist: string | null }) {
  return (
    <Card as="section" tone="hero" className="home-hero home-hero--first" aria-labelledby="home-hero-title">
      <OwnFigure className="home-hero__figure" figure={figure} />
      <div className="home-hero__head">
        <h2 id="home-hero-title" className="home-hero__answer">
          Where do you feel it?
        </h2>
        <p className="home-hero__since">
          {checkIn ? 'Check in before your visit and your body lights up here.' : `Tap the spot on your body${therapist ? ` and ${therapist} knows before you arrive` : ''}.`}
        </p>
        {checkIn ? null : (
          <Link className="button button--primary button--lg" to="/client/log" state={{ from: '/client/home' }}>
            Log how I feel
          </Link>
        )}
      </div>
    </Card>
  )
}
