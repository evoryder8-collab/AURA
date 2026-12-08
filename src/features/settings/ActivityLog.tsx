import { Clock4, TimerOff } from 'lucide-react'
import { Card } from '@/components/design-system/Card'
import { getAppointment, getClient, getTherapist } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { therapistCanAccessClient } from '@/data/demo/team'
import { useAuth } from '@/features/auth/auth-context'
import { fmtDay, fmtTime, minutesLabel, spanLabel } from '@/lib/formatting/time'

/**
 * The practice activity log: who reset a session timer or corrected a session's end time, for which visit and when, newest first.
 * A client's name shows only to a therapist who may open that client's record.
 */
export function ActivityLog() {
  const viewerId = useAuth().demoTherapistId
  const state = useDemoStore()
  const events = [...state.auditEvents].reverse()

  return (
    <Card as="section" title="Activity log" aria-label="Activity log">
      <p className="small muted">
        Every reset of a session timer and every corrected end time is recorded here with who did it and when. Entries cannot be
        edited or removed in the app, and every therapist in the practice can read them.
      </p>
      {events.length ? (
        <ul className="list activity-log">
          {events.map((event) => {
            const actor = getTherapist(state, event.actorId)
            const visit = getAppointment(state, event.appointmentId)
            const client = visit && therapistCanAccessClient(state, viewerId, visit.clientId) ? getClient(state, visit.clientId) : undefined
            return (
              <li key={event.id} className="activity-log__item">
                <span className="activity-log__icon" aria-hidden="true">
                  {event.action === 'session.timer_reset' ? <TimerOff size={18} /> : <Clock4 size={18} />}
                </span>
                <div>
                  <p>
                    <strong>
                      {actor?.displayName ?? 'A former therapist'}{' '}
                      {event.action === 'session.timer_reset' ? 'reset a session timer' : 'corrected a session’s end time'}
                    </strong>
                  </p>
                  <p className="small muted">
                    {visit
                      ? `${client?.displayName ?? 'A client'} · ${fmtDay(visit.startsAt)} ${fmtTime(visit.startsAt)} visit · `
                      : ''}
                    {event.action === 'session.timer_reset'
                      ? `started ${fmtTime(event.startedAt)}, ${minutesLabel(event.elapsedMinutes)} on the clock`
                      : `timer showed ${spanLabel(event.recordedMinutes)}, corrected to ${minutesLabel(event.correctedMinutes)}`}
                  </p>
                  <p className="small">
                    <time dateTime={event.at}>
                      {fmtDay(event.at)} · {fmtTime(event.at)}
                    </time>
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="empty">No session timer has been reset or corrected.</p>
      )}
    </Card>
  )
}
