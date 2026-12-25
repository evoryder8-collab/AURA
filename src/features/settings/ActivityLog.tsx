import { AlertTriangle, Clock4, TimerOff } from 'lucide-react'
import { Card } from '@/components/design-system/Card'
import { getAppointment, getClient, getTherapist, timerLeftRunning } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { therapistCanAccessClient } from '@/data/demo/team'
import { useAuth } from '@/features/auth/auth-context'
import { fmtDay, fmtTime, minutesLabel, spanLabel, unbroken } from '@/lib/formatting/time'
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
    <Card as="section" title="Activity log" aria-label="Activity log" className="settings-log">
      {events.length || open.length ? (
        <ul className="activity-log">
          {open.map(({ visit, timer }) => (
            <li key={`open-${visit.id}`} className="activity-log__item is-open">
              <AlertTriangle size={20} aria-hidden="true" />
              <div>
                <strong>{getTherapist(state, visit.therapistId)?.displayName ?? 'A former therapist'}’s session timer was left running</strong>
                <p>
                  {clientName(visit.clientId)}, visit {unbroken(`${fmtDay(visit.startsAt)} at ${fmtTime(visit.startsAt)}`)}. Started{' '}
                  {unbroken(`${fmtDay(timer.startedAt)} at ${fmtTime(timer.startedAt)}`)}, {timer.stopped ? 'ran' : 'running'} for{' '}
                  {unbroken(spanLabel(timer.minutes))}.
                </p>
              </div>
              <p className="activity-log__when">Not corrected yet</p>
            </li>
          ))}
          {events.map((event) => {
            const actor = getTherapist(state, event.actorId)
            const visit = getAppointment(state, event.appointmentId)
            const Icon = event.action === 'session.timer_reset' ? TimerOff : Clock4
            return (
              <li key={event.id} className="activity-log__item">
                <Icon size={20} aria-hidden="true" />
                <div>
                  <strong>
                    {actor?.displayName ?? 'A former therapist'}{' '}
                    {event.action === 'session.timer_reset' ? 'reset a session timer' : 'corrected a session’s end time'}
                  </strong>
                  <p>
                    {visit ? `${clientName(visit.clientId)}, visit ${unbroken(`${fmtDay(visit.startsAt)} at ${fmtTime(visit.startsAt)}`)}: ` : ''}
                    {event.action === 'session.timer_reset'
                      ? `started ${fmtTime(event.startedAt)}, ${minutesLabel(event.elapsedMinutes)} on the clock`
                      : `timer showed ${spanLabel(event.recordedMinutes)}, corrected to ${minutesLabel(event.correctedMinutes)}`}
                  </p>
                </div>
                <time className="activity-log__when num" dateTime={event.at}>
                  {fmtDay(event.at)} at {fmtTime(event.at)}
                </time>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="activity-log__none">No session timer has been reset or corrected.</p>
      )}
      <p className="settings-note">
        Every reset of a session timer and every corrected end time is recorded here with who did it and when. A timer left
        running is listed until its end time is corrected. Entries cannot be edited or removed in the app, and every therapist in
        the practice can read them.
      </p>
    </Card>
  )
}
