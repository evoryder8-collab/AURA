import { AlertTriangle, Clock4, TimerOff } from 'lucide-react'
import { Card } from '@/components/design-system/Card'
import { getAppointment, getClient, getTherapist, timerLeftRunning } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { therapistCanAccessClient } from '@/data/demo/team'
import { useAuth } from '@/features/auth/auth-context'
import { fmtDay, fmtTime, minutesLabel, spanLabel } from '@/lib/formatting/time'
import { useNow } from '@/lib/useNow'

/**
 * The practice activity log: who reset a session timer or corrected a session's end time, for which visit and when, newest first.
 * A timer left running leads the list until its end time is corrected, so it is seen before it is put right.
 * A client's name shows only to a therapist who may open that client's record.
 */
export function ActivityLog() {
  const viewerId = useAuth().demoTherapistId
  const state = useDemoStore()
  const now = useNow()
  const events = [...state.auditEvents].reverse()
  const open = state.appointments.flatMap((visit) => {
    const timer = timerLeftRunning(visit, now)
    return timer ? [{ visit, timer }] : []
  })
  const clientName = (clientId: string) =>
    (therapistCanAccessClient(state, viewerId, clientId) ? getClient(state, clientId)?.displayName : undefined) ?? 'A client'

  return (
    <Card as="section" title="Activity log" aria-label="Activity log">
      <p className="small muted">
        Every reset of a session timer and every corrected end time is recorded here with who did it and when. A timer left
        running is listed until its end time is corrected. Entries cannot be edited or removed in the app, and every therapist in
        the practice can read them.
      </p>
      {events.length || open.length ? (
        <ul className="list activity-log">
          {open.map(({ visit, timer }) => (
            <li key={`open-${visit.id}`} className="activity-log__item">
              <span className="activity-log__icon" aria-hidden="true">
                <AlertTriangle size={18} />
              </span>
              <div>
                <p>
                  <strong>{getTherapist(state, visit.therapistId)?.displayName ?? 'A former therapist'}’s session timer was left running</strong>
                </p>
                <p className="small muted">
                  {clientName(visit.clientId)} · {fmtDay(visit.startsAt)} {fmtTime(visit.startsAt)} visit · started {fmtDay(timer.startedAt)} at{' '}
                  {fmtTime(timer.startedAt)}, {timer.stopped ? 'ran' : 'running'} for {spanLabel(timer.minutes)}
                </p>
                <p className="small activity-log__open">Not corrected yet</p>
              </div>
            </li>
          ))}
          {events.map((event) => {
            const actor = getTherapist(state, event.actorId)
            const visit = getAppointment(state, event.appointmentId)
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
                      ? `${clientName(visit.clientId)} · ${fmtDay(visit.startsAt)} ${fmtTime(visit.startsAt)} visit · `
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
