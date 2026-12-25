import { clsx } from 'clsx'
import { PainChip } from '@/components/ui/PainChip'
import { Portrait } from '@/components/ui/Portrait'
import type { DemoAppointment, DemoState } from '@/data/demo/model'
import { clientAppointments, clientObservations, getTherapist } from '@/data/demo/selectors'
import { SESSION_RESPONSE_LABEL, areaKeyLabel, areaLabel, type CareObservation } from '@/domain/care'
import { serviceName } from '@/features/visits/slots'
import { fmtTime, minutesLabel, relativeDay } from '@/lib/formatting/time'

/** Every visit and everything logged between visits, newest first. Without the client's consent, the visits alone. */
export function ProfileHistory({ clientId, healthShared, state, now }: { clientId: string; healthShared: boolean; state: DemoState; now: number }) {
  const visits = clientAppointments(state, clientId).filter((item) => item.status === 'completed')
  const logs = healthShared ? clientObservations(state, clientId).filter((item) => item.source === 'home') : []
  const items = [...visits.map((visit) => ({ at: visit.startsAt, visit })), ...logs.map((log) => ({ at: log.observedAt, log }))].sort((a, b) => b.at.localeCompare(a.at))
  if (!items.length) return <p className="empty">Visits and entries appear here once there are any.</p>
  return (
    <section className="card" aria-labelledby="history-title">
      <h2 id="history-title" className="title-md">
        {visits.length} {visits.length === 1 ? 'visit' : 'visits'}
        {healthShared ? `, ${logs.length} ${logs.length === 1 ? 'entry' : 'entries'} between visits` : ', health details are private'}
      </h2>
      <ol className="timeline">
        {items.map((item) => (
          <li key={'visit' in item ? item.visit.id : item.log.id} className={clsx('timeline__item', 'visit' in item && 'timeline__item--visit')}>
            <span className="timeline__when">
              <strong>{relativeDay(item.at, now)}</strong> <span className="num">{fmtTime(item.at)}</span>
            </span>
            {'visit' in item ? <Visit visit={item.visit} healthShared={healthShared} state={state} /> : <HomeEntry entry={item.log} />}
          </li>
        ))}
      </ol>
    </section>
  )
}

function Scores({ entry }: { entry: CareObservation }) {
  return entry.entries.map((point) => (
    <span key={`${point.region}:${point.side}`} className="timeline__entry">
      <PainChip score={point.pain} /> {areaLabel(point.region, point.side)}
    </span>
  ))
}

function HomeEntry({ entry }: { entry: CareObservation }) {
  return (
    <div className="timeline__body">
      <p className="timeline__title">Logged at home</p>
      <div className="timeline__scores">
        <Scores entry={entry} />
      </div>
      {entry.note ? <p className="timeline__quote">“{entry.note}”</p> : null}
    </div>
  )
}

function Visit({ visit, healthShared, state }: { visit: DemoAppointment; healthShared: boolean; state: DemoState }) {
  const therapist = getTherapist(state, visit.therapistId)
  const summary = visit.session?.summary
  const credit = state.bonusCredits.find((entry) => entry.appointmentId === visit.id)
  const arrival = healthShared ? state.observations.find((entry) => entry.appointmentId === visit.id && entry.source === 'arrival') : undefined
  const confirmations = healthShared ? state.confirmations.filter((entry) => entry.appointmentId === visit.id) : []
  const reply = healthShared ? state.followUps.find((entry) => entry.appointmentId === visit.id) : undefined
  const arrivalNote = healthShared ? visit.arrival?.note : undefined
  return (
    <div className="timeline__body">
      <p className="timeline__title">
        <Portrait name={therapist?.displayName ?? ''} portrait={therapist?.portrait} size="xs" />
        Visit with {therapist?.preferredName}
      </p>
      <p className="timeline__facts">
        {serviceName(visit.sessionType)}, {minutesLabel(summary?.actualMinutes ?? visit.durationMinutes)}
        {summary ? ` of ${summary.bookedMinutes} booked` : ' booked'}
        {credit && credit.minutes > 0 ? `, ${credit.minutes} of them extra care` : ''}
      </p>
      {arrival || confirmations.length ? (
        <div className="timeline__scores">
          {arrival ? <Scores entry={arrival} /> : null}
          {confirmations.map((entry) => (
            <span key={entry.id} className="timeline__entry">
              {areaKeyLabel(entry.area)} confirmed from an earlier entry
            </span>
          ))}
        </div>
      ) : null}
      {arrivalNote ? (
        <p>
          At arrival: <span className="timeline__quote">“<span>{arrivalNote}</span>”</span>
        </p>
      ) : null}
      {reply ? (
        <p>
          The next day: <strong>{SESSION_RESPONSE_LABEL[`${reply.response}`].toLocaleLowerCase()}</strong>
          {reply.note ? (
            <>
              , <span className="timeline__quote">“<span>{reply.note}</span>”</span>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  )
}
