import { describe, expect, it } from 'vitest'
import { attentionRank, attentionReason, attentionText, looksFirst, type CareObservation, type FollowUpResponse, type SessionResponse } from './index'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 10, 23, 8)
const at = (days: number) => new Date(NOW + days * DAY).toISOString()

/** A visit whose arrival score is `pain`; it ends an hour after arrival. */
const visit = (days: number) => ({ id: `visit${days}`, startsAt: at(days), endedAt: at(days + 1 / 24), arrivalCompleted: true })
const score = (days: number, pain: number, source: CareObservation['source'] = 'home', appointmentId?: string): CareObservation => ({
  id: `obs${days}`,
  clientId: 'client-1',
  source,
  observedAt: at(days),
  recordedAt: at(days),
  recordedBy: { role: 'client', id: 'client-1' },
  entries: [{ region: 'shoulder', side: 'left', pain }],
  ...(appointmentId ? { appointmentId } : {}),
})
const arrival = (days: number, pain: number) => score(days, pain, 'arrival', `visit${days}`)
const reply = (days: number, response: SessionResponse): FollowUpResponse => ({ id: 'reply', clientId: 'client-1', appointmentId: `visit${days}`, respondedAt: at(days + 1), response })

const reason = (input: { visits?: number[]; observations: CareObservation[]; followUps?: FollowUpResponse[]; next?: number }) =>
  attentionReason({
    visits: (input.visits ?? []).map(visit),
    observations: input.observations,
    confirmations: [],
    followUps: input.followUps ?? [],
    nextVisitAt: input.next === undefined ? undefined : at(input.next),
    now: NOW,
  })

describe('who deserves attention first', () => {
  it('names an area reported two or more points higher since the last visit, by its latest score', () => {
    const observations = [arrival(-7, 3), score(-3, 7), score(-1, 5)]
    expect(reason({ visits: [-7], observations })).toEqual({ kind: 'higher_since_visit', area: 'shoulder:left', from: 3, to: 5, at: at(-1) })
    expect(reason({ visits: [-7], observations: [arrival(-7, 3), score(-1, 4)] })).toBeNull()
    expect(reason({ visits: [-7], observations: [arrival(-7, 3), score(-3, 7), score(-1, 3)] })).toBeNull()
  })

  it('names a worse next-day reply to the last visit, and not one to an earlier visit', () => {
    const observations = [arrival(-14, 3), arrival(-3, 3)]
    expect(reason({ visits: [-14, -3], observations, followUps: [reply(-3, -1)] })).toMatchObject({ kind: 'worse_next_day', response: -1 })
    expect(reason({ visits: [-14, -3], observations, followUps: [reply(-14, -2)] })).toBeNull()
  })

  it('asks to consider review only after four visits in a row at 5 or higher', () => {
    const days = [-28, -21, -14, -7]
    const at5 = days.map((offset) => arrival(offset, 5))
    expect(reason({ visits: days, observations: at5 })).toEqual({ kind: 'high_at_each_visit', area: 'shoulder:left', visits: 4 })
    expect(reason({ visits: days.slice(1), observations: at5.slice(1) })).toBeNull()
    expect(reason({ visits: days, observations: [...at5.slice(0, 2), arrival(-14, 4), arrival(-7, 6)] })).toBeNull()
  })

  it('names a quiet stretch only when a visit is close, and never for someone with nothing recorded', () => {
    const observations = [arrival(-12, 3)]
    expect(reason({ visits: [-12], observations, next: 1 })).toEqual({ kind: 'quiet_before_visit', days: 12 })
    expect(reason({ visits: [-12], observations, next: 6 })).toBeNull()
    expect(reason({ visits: [-12], observations })).toBeNull()
    expect(reason({ visits: [-8], observations: [arrival(-8, 3)], next: 1 })).toBeNull()
    expect(reason({ observations: [], next: 1 })).toBeNull()
  })

  it('puts a quiet stretch behind every change, level with having no reason at all', () => {
    const quiet = { kind: 'quiet_before_visit', days: 12 } as const
    const high = { kind: 'high_at_each_visit', area: 'shoulder:left', visits: 4 } as const
    expect(looksFirst(high)).toBe(true)
    expect(looksFirst(quiet)).toBe(false)
    expect(attentionRank(high)).toBeLessThan(attentionRank(quiet))
    expect(attentionRank(quiet)).toBe(attentionRank(null))
  })

  it('states facts in plain words and never a cause or a diagnosis', () => {
    const lines = [
      attentionText({ kind: 'higher_since_visit', area: 'shoulder:left', from: 3, to: 6, at: at(-1) }),
      attentionText({ kind: 'worse_next_day', response: -1, at: at(-1) }),
      attentionText({ kind: 'high_at_each_visit', area: 'shoulder:left', visits: 6 }),
      attentionText({ kind: 'quiet_before_visit', days: 12 }),
    ]
    expect(lines).toEqual([
      'Left shoulder recorded at 6, 3 points higher than at the last visit',
      'Felt a little worse the day after the last visit',
      'Left shoulder recorded at 5 or higher at each of the last 6 visits. Consider review.',
      'No entries for 12 days, with a visit coming up',
    ])
  })
})
