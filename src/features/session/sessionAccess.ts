import type { DemoAppointment, DemoState } from '@/data/demo/model'
import { getClient, sessionPointsFor } from '@/data/demo/selectors'
import type { SessionPainPoint } from '@/domain/care'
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

/**
 * The session's points; without consent to share health details, only what the client said at this arrival.
 * A confirmed point keeps its score, but its words were written at home and stay there.
 */
export function visibleSessionPoints(state: DemoState, appointment: DemoAppointment): SessionPainPoint[] {
  const client = getClient(state, appointment.clientId)
  const points = sessionPointsFor(state, appointment)
  if (client && healthDataShared(client)) return points
  return points
    .filter((point) => point.status !== 'unconfirmed')
    .map(({ note, ...point }) => (note && point.status !== 'confirmed' ? { ...point, note } : point))
}
