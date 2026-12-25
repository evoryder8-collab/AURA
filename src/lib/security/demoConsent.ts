import type { DemoClient } from '@/data/demo/model'
import { evaluateConsentGuard, type ConsentRecord, type ConsentType } from '@/domain/rules'

const mapping: Record<keyof DemoClient['consents'], ConsentType> = {
  healthData: 'health_data',
  photography: 'photography',
  reminders: 'reminders',
  handoff: 'handoff',
  aiProcessing: 'ai_processing',
}

export function demoConsentRecords(client: DemoClient): ConsentRecord[] {
  return Object.entries(client.consents).map(([key, granted]) => ({
    id: `demo-consent-${client.id}-${key}`,
    clientId: client.id,
    consentType: mapping[key as keyof DemoClient['consents']],
    version: 1,
    granted,
    grantedAt: granted ? new Date(Date.now() - 86_400_000).toISOString() : null,
    revokedAt: null,
  }))
}

/** Whether an assigned therapist may see what this client recorded, by the same guard as every other health read. */
export const healthDataShared = (client: DemoClient): boolean =>
  evaluateConsentGuard({
    action: 'read_health_data',
    actorRole: 'therapist',
    actorClientId: null,
    targetClientId: client.id,
    therapistCanAccessClient: true,
    consents: demoConsentRecords(client),
    freshAuthenticationAt: null,
  }).allowed

/** Why no report for a doctor can be prepared or opened for this client, or null when it can. */
export const reportRefusal = (client: DemoClient): string | null =>
  !healthDataShared(client)
    ? `${client.preferredName} keeps health details private, so there is nothing to put in a report.`
    : client.consents.handoff
      ? null
      : `${client.preferredName} has turned off reports for a doctor. That choice is on their own page, under Me.`
