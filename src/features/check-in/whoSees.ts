import type { DemoClient, DemoState } from '@/data/demo/model'
import { clientAppointments, getTherapist, nextAppointment } from '@/data/demo/selectors'
import { healthDataShared } from '@/lib/security/demoConsent'
import { unbroken, whenPhrase } from '@/lib/formatting/time'

/** Who reads what was just recorded, and when. Never promises a reader the client has not allowed. */
export function whoSees(state: DemoState, client: DemoClient, now: number): string {
  if (!healthDataShared(client)) return 'Only you can see it. Your health details are private.'
  const visit = nextAppointment(clientAppointments(state, client.id), now)
  const therapist = getTherapist(state, visit?.therapistId)
  return visit && therapist
    ? `${therapist.preferredName} will see this before your visit ${unbroken(whenPhrase(visit.startsAt, now))}.`
    : 'It will be there for your therapist at your next visit.'
}
