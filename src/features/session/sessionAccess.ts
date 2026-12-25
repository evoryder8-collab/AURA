import type { DemoAppointment, DemoState } from '@/data/demo/model'
import { getClient, sessionPointsFor } from '@/data/demo/selectors'
import { healthDataShared } from '@/lib/security/demoConsent'

/**
 * Session Mode and Finish share this one rule. Only the booking's therapist runs a session,
 * because its Bonus Care is credited to them.
 */
export function canRunSession(
  appointment: DemoAppointment | undefined,
  therapistId: string | null | undefined,
): appointment is DemoAppointment {
  return Boolean(appointment && therapistId && appointment.therapistId === therapistId)
}

/** The session's points; without consent to share health details, only what the client said at this arrival. */
export function visibleSessionPoints(state: DemoState, appointment: DemoAppointment) {
  const client = getClient(state, appointment.clientId)
  const shared = Boolean(client && healthDataShared(client))
  return sessionPointsFor(state, appointment).filter((point) => shared || point.status !== 'unconfirmed')
}
