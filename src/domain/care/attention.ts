import { isGap, latestByArea } from './observations'
import { painAtVisits, type VisitRef } from './recovery'
import { areaKeyLabel, type AreaKey } from './regions'
import { CHANGE_POINTS } from './trend'
import { SESSION_RESPONSE_LABEL, type ArrivalConfirmation, type CareObservation, type FollowUpResponse, type SessionResponse } from './types'

/** A score of 5 or higher is in the upper half of the scale. */
export const HIGH_SCORE = 5
/** How many visits in a row at `HIGH_SCORE` or higher before a review is worth considering. */
export const HIGH_VISITS = 4
/** A visit within three days is soon enough for a quiet stretch to matter. */
const SOON_MS = 3 * 86_400_000

/**
 * Why a client may deserve a look first. Each reason restates what was recorded; none explains it or
 * says what to do beyond "consider review".
 */
export type AttentionReason =
  | { readonly kind: 'higher_since_visit'; readonly area: AreaKey; readonly from: number; readonly to: number; readonly at: string }
  | { readonly kind: 'worse_next_day'; readonly response: SessionResponse; readonly at: string }
  | { readonly kind: 'high_at_each_visit'; readonly area: AreaKey; readonly visits: number }
  | { readonly kind: 'quiet_before_visit'; readonly days: number }

/**
 * Reasons to look at a client first, most pressing first. A quiet stretch is not one of them: most clients are
 * quiet between visits, so it stands with the client's coming visit instead.
 */
const LOOK_FIRST: readonly AttentionReason['kind'][] = ['higher_since_visit', 'worse_next_day', 'high_at_each_visit']

/** Where a client stands in the therapist's lists: the smaller, the sooner. Equal ranks go by next visit. */
export const attentionRank = (reason: AttentionReason | null) => (reason && looksFirst(reason) ? LOOK_FIRST.indexOf(reason.kind) : LOOK_FIRST.length)

export const looksFirst = (reason: AttentionReason | null) => reason !== null && LOOK_FIRST.includes(reason.kind)

/** The first reason that holds, by fixed rules over recorded entries, or null. */
export function attentionReason(input: {
  /** Completed visits, oldest first. `endedAt` closes the visit: later entries came after it. */
  readonly visits: ReadonlyArray<VisitRef & { readonly endedAt: string }>
  readonly observations: readonly CareObservation[]
  readonly confirmations: readonly ArrivalConfirmation[]
  readonly followUps: readonly FollowUpResponse[]
  readonly nextVisitAt?: string | undefined
  readonly now: number
}): AttentionReason | null {
  const { visits, observations, confirmations, now } = input
  const latest = [...latestByArea(observations, confirmations, new Date(now).toISOString()).values()]
  const lastVisit = visits.at(-1)

  if (lastVisit) {
    const before = latestByArea(observations, confirmations, lastVisit.endedAt)
    const risen = latest
      .flatMap((point) => {
        const from = before.get(point.area)?.pain
        const since = Date.parse(point.observedAt) > Date.parse(lastVisit.endedAt)
        return since && from !== undefined && point.pain - from >= CHANGE_POINTS ? [{ point, from }] : []
      })
      .sort((a, b) => b.point.pain - b.from - (a.point.pain - a.from) || b.point.pain - a.point.pain)[0]
    if (risen) {
      return { kind: 'higher_since_visit', area: risen.point.area, from: risen.from, to: risen.point.pain, at: risen.point.observedAt }
    }

    const reply = input.followUps.find((item) => item.appointmentId === lastVisit.id)
    if (reply && reply.response < 0) return { kind: 'worse_next_day', response: reply.response, at: reply.respondedAt }

    const recent = painAtVisits(input).reverse()
    const high = (recent[0] ?? [])
      .map(({ area }) => {
        const settled = recent.findIndex((points) => !points.some((point) => point.area === area && point.pain >= HIGH_SCORE))
        return { area, visits: settled === -1 ? recent.length : settled }
      })
      .sort((a, b) => b.visits - a.visits)[0]
    if (high && high.visits >= HIGH_VISITS) return { kind: 'high_at_each_visit', ...high }
  }

  const lastEntryAt = Math.max(...latest.map((point) => Date.parse(point.observedAt)))
  const nextAt = input.nextVisitAt ? Date.parse(input.nextVisitAt) : Infinity
  if (latest.length && nextAt >= now && nextAt - now <= SOON_MS && isGap(lastEntryAt, now)) {
    return { kind: 'quiet_before_visit', days: Math.floor((now - lastEntryAt) / 86_400_000) }
  }
  return null
}

/** For the therapist: the reason as one plain line. */
export function attentionText(reason: AttentionReason): string {
  switch (reason.kind) {
    case 'higher_since_visit':
      return `${areaKeyLabel(reason.area)} recorded at ${reason.to}, ${reason.to - reason.from} points higher than at the last visit`
    case 'worse_next_day':
      return `Felt ${SESSION_RESPONSE_LABEL[`${reason.response}`].toLocaleLowerCase()} the day after the last visit`
    case 'high_at_each_visit':
      return `${areaKeyLabel(reason.area)} recorded at ${HIGH_SCORE} or higher at each of the last ${reason.visits} visits. Consider review.`
    case 'quiet_before_visit':
      return `No entries for ${reason.days} days, with a visit coming up`
  }
}
