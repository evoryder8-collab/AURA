import { Link } from 'react-router-dom'
import type { DemoAppointment, DemoState } from '@/data/demo/model'
import { arrivalWords, clientSummary, preVisitUpdates, sessionPointsFor } from '@/data/demo/selectors'
import { areaLabel } from '@/domain/care'
import type { BodyMarker } from '@/features/body/BodyStage'
import { BodyFocus } from '@/features/clients/BodyFocus'
import { Story, Words } from '@/features/clients/Story'
import { isDue, isRunning, serviceName } from '@/features/visits/slots'
import { VisitAction } from '@/features/visits/VisitAction'
import { fmtTime, minutesLabel, unbroken, untilPhrase } from '@/lib/formatting/time'
import { useMediaQuery } from '@/lib/useMediaQuery'
import './next-visit.css'

/** The visit at hand: who, when, where it hurts and what changed, with the one thing to do next. */
export function NextVisit({ appointment, state, now }: { appointment: DemoAppointment; state: DemoState; now: number }) {
  const wide = useMediaQuery('(min-width: 1000px)')
  const summary = clientSummary(state, appointment.clientId, now)
  if (!summary) return null
  const { client, healthShared } = summary
  const started = isRunning(appointment)
  const points = healthShared ? sessionPointsFor(state, appointment) : []
  const markers: BodyMarker[] = points.map((point) => ({ area: point.area, pain: point.pain, label: areaLabel(point.region, point.side) }))
  const due = isDue(appointment, now)
  const record = (
    <Link className={`button button--${due ? 'secondary' : 'primary'} button--lg`} to={`/therapist/clients/${client.id}`}>
      Full record
    </Link>
  )
  // What was written for the therapist at arrival comes first; words from home need the client's consent.
  const words = arrivalWords(appointment) ?? (healthShared ? preVisitUpdates(state, appointment).find((update) => update.note) : undefined)
  return (
    <section className="next card card--hero rise" aria-labelledby="next-name">
      <div className="next__grid">
        <div className="next__who">
          <p className="next__when">
            <strong className="num">{fmtTime(appointment.startsAt)}</strong>
            {started ? <span>In session now</span> : <span>{untilPhrase(appointment.startsAt, now)}</span>}
          </p>
          <h2 id="next-name" className="next__name">
            {client.displayName}
          </h2>
          <p className="next__service">
            {serviceName(appointment.sessionType)}, {unbroken(minutesLabel(appointment.durationMinutes))}
          </p>
        </div>

        <div className="next__body">
          <BodyFocus figure={client.figure} markers={markers} label={`${client.preferredName}'s reported areas`} live={wide} />
        </div>

        <Story className="next__story" summary={summary} points={points} now={now} />

        {words ? <Words name={client.preferredName} entry={words} now={now} className="next__words" /> : null}

        <div className="next__actions">
          {/* Ahead of the day, reading up on the client is the next step; on the day, their arrival is. */}
          {due ? null : record}
          <VisitAction appointment={appointment} now={now} />
          {due ? record : null}
        </div>
      </div>
    </section>
  )
}
