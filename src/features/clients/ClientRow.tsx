import { Link } from 'react-router-dom'
import { Spark } from '@/components/charts'
import { Portrait } from '@/components/ui/Portrait'
import type { DemoState } from '@/data/demo/model'
import { getTherapist, type ClientSummary } from '@/data/demo/selectors'
import { attentionText, changeAmount } from '@/domain/care'
import { dayPhrase, fmtShortDate, fmtTime, relativeDay, unbroken } from '@/lib/formatting/time'
import { ThenNowFigure } from './ThenNowFigure'
import './client-row.css'

/** What there is to say about the record in a few words, when no rule asks for a closer look. */
function recordLine({ healthShared, areaLabel, lastRecordedAt, visitCount }: ClientSummary, now: number) {
  if (!healthShared) return 'Health details are not shared'
  if (!areaLabel || !lastRecordedAt) return visitCount ? 'Nothing recorded lately' : 'First visit, nothing recorded yet'
  return `${areaLabel}, last entry ${unbroken(dayPhrase(lastRecordedAt, now))}`
}

/** One client in a glance: who, why to look, the curve, then and now, and when they come next. */
export function ClientRow({ summary, state, therapistId, now }: { summary: ClientSummary; state: DemoState; therapistId: string; now: number }) {
  const { client, areaLabel, trend, series, attention, nextVisit, lastVisit } = summary
  const own = nextVisit?.therapistId === therapistId
  const withWhom = own ? 'you' : (getTherapist(state, nextVisit?.therapistId)?.preferredName ?? 'a colleague')
  return (
    <Link className="client-row" to={`/therapist/clients/${client.id}`} data-attention={attention ? '' : undefined}>
      <Portrait name={client.displayName} size="sm" />
      <span className="client-row__who">
        <strong>{client.displayName}</strong>
        <span className="client-row__line">{attention ? attentionText(attention) : recordLine(summary, now)}</span>
      </span>
      {trend ? (
        <>
          <Spark label={`${areaLabel} pain`} points={series} className="client-row__spark" />
          <span className="client-row__scores">
            <ThenNowFigure trend={trend} />
            <span className="client-row__change" aria-hidden="true">
              {/* The reason beside it already counts points, from the last visit; two counts in one row would read as a contradiction. */}
              {attention?.kind === 'higher_since_visit' ? `since ${fmtShortDate(trend.first.at)}` : changeAmount(trend)}
            </span>
          </span>
        </>
      ) : null}
      <span className="client-row__next">
        {nextVisit ? (
          <>
            <span className="visually-hidden">Next visit </span>
            <span className="client-row__day">
              {relativeDay(nextVisit.startsAt, now)} <span className="num">{fmtTime(nextVisit.startsAt)}</span>
            </span>
            <span className="client-row__with" data-own={own || undefined}>
              {' '}
              with {withWhom}
            </span>
          </>
        ) : (
          <>
            <span className="client-row__day">No visit booked</span>
            {lastVisit ? <span className="client-row__with"> last seen {unbroken(dayPhrase(lastVisit.startsAt, now))}</span> : null}
          </>
        )}
      </span>
    </Link>
  )
}
