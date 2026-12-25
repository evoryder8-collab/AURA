import { Link } from 'react-router-dom'
import { Card } from '@/components/design-system/Card'
import { Portrait } from '@/components/ui/Portrait'
import type { DemoAppointment, DemoTherapist } from '@/data/demo/model'
import type { SessionResponse } from '@/domain/care'
import { FeelingFace } from '@/features/follow-up/FeelingFace'
import { responseLabel } from '@/features/follow-up/responses'
import { fmtDay, minutesLabel } from '@/lib/formatting/time'

export type PastVisit = {
  readonly visit: DemoAppointment
  readonly therapist: DemoTherapist | undefined
  /** Minutes given beyond the booked time, from the ledger. */
  readonly extra: number
  readonly response: SessionResponse | undefined
  /** The day-after question can still be answered. */
  readonly open: boolean
}

/**
 * The length is said once the therapist has reviewed it (a timer may have been stopped late or left running); until
 * then a started session claims no length, and one that never started says so.
 */
function lengthOf({ status, session, durationMinutes }: DemoAppointment, name: string) {
  if (session?.summary && status === 'completed') return `${minutesLabel(session.summary.actualMinutes)} with ${name}`
  const booked = `Booked ${minutesLabel(durationMinutes)} with ${name}`
  return session ? booked : `${booked}, not recorded`
}

/** One line a visit: when and with whom, the minutes given on top, and how the day after felt. */
export function PastVisits({ visits }: { visits: readonly PastVisit[] }) {
  const key = [
    visits.some(({ response }) => response !== undefined) && 'The face shows how you felt the day after.',
    visits.some(({ extra }) => extra > 0) && 'Minutes with a plus were free extra care.',
  ].filter(Boolean)
  return (
    <Card as="section" className="past" aria-labelledby="past-title">
      <h2 id="past-title" className="title-md">
        Past visits
      </h2>
      {key.length ? <p className="past__key">{key.join(' ')}</p> : null}
      <ul>
        {visits.map(({ visit, therapist, extra, response, open }) => (
          <li key={visit.id}>
            <Portrait name={therapist?.displayName ?? 'Therapist'} portrait={therapist?.portrait} size="sm" />
            <strong>{fmtDay(visit.startsAt)}</strong>{' '}
            <span className="past__length">{lengthOf(visit, therapist?.preferredName ?? 'your therapist')}</span>
            {extra > 0 ? (
              <span className="past__extra num">
                <span aria-hidden="true">+{extra} min</span>
                <span className="visually-hidden">{minutesLabel(extra)} extra care</span>
              </span>
            ) : null}
            {response === undefined ? null : (
              <span className="past__felt">
                <FeelingFace response={response} size={36} />
                <span>{responseLabel(response)}</span>
              </span>
            )}
            {open ? (
              <Link className="button button--secondary button--md past__ask" to={`/client/follow-up/${visit.id}`}>
                How are you feeling since?
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  )
}
