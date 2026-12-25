import { clsx } from 'clsx'
import type { ReactNode } from 'react'
import { Spark } from '@/components/charts'
import { SUMMARY_DAYS, type ClientSummary } from '@/data/demo/selectors'
import { areaLabel, attentionText, changeAmount, getRegion, parseAreaKey, type AreaPoint, type CareObservation } from '@/domain/care'
import { dayPhrase, fmtShortDate, relativeDay, unbroken, whenPhrase } from '@/lib/formatting/time'
import { ThenNowFigure } from './ThenNowFigure'
import './story.css'

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })

/** Where it hurts, then and now, and what changed since the last visit. Says so plainly when there is nothing to tell. */
export function Story({
  summary,
  points,
  now,
  className,
  curve = true,
  children,
}: {
  summary: ClientSummary
  points: ReadonlyArray<Pick<AreaPoint, 'region' | 'side' | 'pain'>>
  now: number
  className?: string
  /** The profile draws the same scores large below, so it leaves the small curve out. */
  curve?: boolean
  /** Stands under the story, such as the client's own words. */
  children?: ReactNode
}) {
  const { client, healthShared, area, areaLabel: label, trend, series, sinceVisit, attention, lastVisit } = summary
  if (!healthShared || !trend || !area) {
    return (
      <div className={clsx('story', className)}>
        <h3>{healthShared ? (lastVisit ? 'Nothing recorded lately' : 'First visit') : 'Health details are private'}</h3>
        <p className="story__since">
          {healthShared
            ? `${client.preferredName} has not marked anything ${lastVisit ? `in the last ${SUMMARY_DAYS} days` : 'yet'}. Arrival starts with a clear body map.`
            : `${client.preferredName} has not agreed to share them. Ask in person before you begin.`}
        </p>
      </div>
    )
  }
  const main = parseAreaKey(area)
  const others = points
    .filter((point) => point.region !== main?.region)
    .flatMap((point, _, all) => {
      const twin = all.find((other) => other.region === point.region && other.side !== point.side && other.pain === point.pain && other.side !== 'centre')
      if (!twin || point.side === 'centre') return `${areaLabel(point.region, point.side).toLocaleLowerCase()} ${point.pain}`
      return point.side === 'left' ? `both ${getRegion(point.region).plural.toLocaleLowerCase()} ${point.pain}` : []
    })
  return (
    <div className={clsx('story', className)}>
      <h3>{label}</h3>
      <div className="story__answer">
        <ThenNowFigure trend={trend} size="lg" />
        <p className="story__change">
          {changeAmount(trend)}
          {trend.count > 1 ? <span> since {unbroken(fmtShortDate(trend.first.at))}</span> : <span>, {relativeDay(trend.latest.at, now).toLocaleLowerCase()}</span>}
        </p>
      </div>
      {curve && trend.count > 1 ? (
        <Spark label={`${label} pain`} points={series} ends={[fmtShortDate(trend.first.at), relativeDay(trend.latest.at, now)]} className="story__spark" />
      ) : null}
      <p className="story__since">
        {attention && attention.kind !== 'higher_since_visit'
          ? attentionText(attention)
          : lastVisit
            ? `${sinceVisit ? changeAmount(sinceVisit) : 'No new entries'} since the last visit ${unbroken(dayPhrase(lastVisit.startsAt, now))}`
            : 'No visits yet'}
      </p>
      {others.length ? <p className="story__also">Also {list.format(others.map(unbroken))}</p> : null}
      {children}
    </div>
  )
}

/** What the client wrote, in their words and with its date. */
export function Words({ name, entry, now, className }: { name: string; entry: Pick<CareObservation, 'note' | 'observedAt'>; now: number; className?: string }) {
  return (
    <figure className={clsx('words', className)}>
      <blockquote>“{entry.note}”</blockquote>
      <figcaption>
        {name}, {whenPhrase(entry.observedAt, now)}
      </figcaption>
    </figure>
  )
}
