import { describe, expect, it } from 'vitest'
import type { CareObservation, RomMeasurement } from '@/domain/care'
import {
  DAY_MS,
  emptyAnswer,
  findGaps,
  lineSegments,
  painSeries,
  rangeWindow,
  romGroups,
  type TimeWindow,
  type Visit,
} from './model'

const NOW = Date.parse('2026-11-23T12:00:00Z')
const at = (daysAgo: number, hour = 10) => NOW - daysAgo * DAY_MS + (hour - 12) * 3_600_000
const iso = (time: number) => new Date(time).toISOString()

function observation(id: string, daysAgo: number, pain: number, source: CareObservation['source'], extra: Partial<CareObservation> = {}): CareObservation {
  const time = iso(at(daysAgo))
  return {
    id,
    clientId: 'c',
    source,
    observedAt: time,
    recordedAt: time,
    recordedBy: { role: 'client', id: 'c' },
    entries: [{ region: 'shoulder', side: 'left', pain }],
    ...extra,
  }
}

const visit = (id: string, daysAgo: number, therapistName = 'Pratana'): Visit => ({
  id,
  at: at(daysAgo),
  end: at(daysAgo) + 3_600_000,
  therapistId: `t-${therapistName}`,
  therapistName,
})

const window: TimeWindow = { from: at(30, 0), to: NOW, startsAtFirstEntry: false }

describe('findGaps', () => {
  it('marks every stretch longer than eight days, including the end of the window', () => {
    const gaps = findGaps([at(28), at(26), at(17), at(15)], window)
    expect(gaps.map((gap) => Math.round((gap.to - gap.from) / DAY_MS))).toEqual([9, 15])
    expect(gaps.at(-1)?.trailing).toBe(true)
    expect(gaps.every((gap) => gap.label === 'No entries')).toBe(true)
  })

  it('does not mark a weekly rhythm', () => {
    expect(findGaps([at(29), at(22), at(15), at(8), at(1)], window)).toEqual([])
  })
})

describe('lineSegments', () => {
  it('never bridges a gap', () => {
    const points = [at(28), at(26), at(17), at(15)].map((time) => ({ at: time }))
    const segments = lineSegments(points, findGaps(points.map((point) => point.at), window))
    expect(segments.map((segment) => segment.length)).toEqual([2, 2])
  })
})

describe('rangeWindow', () => {
  const visits = [40, 33, 26, 19, 12, 5, 1].map((daysAgo, index) => visit(`v${index}`, daysAgo))

  it('starts the visit range at the day of the sixth-last visit and always ends today', () => {
    const range = rangeWindow('visits', visits, at(40), NOW)
    expect(new Date(range.from).getDate()).toBe(new Date(at(33)).getDate())
    expect(range.to).toBe(NOW)
  })

  it('starts at the first entry when the range reaches back further than anything recorded', () => {
    const range = rangeWindow('days90', visits, at(40), NOW)
    expect(range.startsAtFirstEntry).toBe(true)
    expect(range.from).toBeLessThanOrEqual(at(40))
    expect(range.from).toBeGreaterThan(at(41))
  })
})

describe('painSeries and emptyAnswer', () => {
  const visits = [visit('v1', 14, 'Wassana'), visit('v2', 7)]
  const observations = [
    observation('a1', 14, 6, 'arrival', { appointmentId: 'v1' }),
    observation('h1', 10, 5, 'home', { note: 'Desk day.' }),
    observation('f2', 6, 4, 'follow_up', { appointmentId: 'v2' }),
  ]
  // v2 had no arrival score: the client confirmed the home entry instead.
  const confirmations = [{ id: 'k', clientId: 'c', appointmentId: 'v2', observationId: 'h1', area: 'shoulder:left' as const, confirmedAt: iso(at(7)) }]

  it('keeps a confirmed entry as one point that carries its confirmation', () => {
    const points = painSeries(observations, confirmations, 'shoulder:left', window, visits)
    expect(points.map((point) => point.observationId)).toEqual(['a1', 'h1', 'f2'])
    expect(points[1]?.confirmations).toHaveLength(1)
    expect(points[1]?.confirmations[0]?.visit?.id).toBe('v2')
  })

  it('says what was last known when the range holds no entry', () => {
    const recent: TimeWindow = { from: at(5, 0), to: NOW, startsAtFirstEntry: false }
    const [, , last] = painSeries(observations, confirmations, 'shoulder:left', window, visits)
    const said = emptyAnswer({ earlier: last!, visits, window: recent, audience: 'therapist', clientName: 'Mira', now: NOW })
    expect(said.replace(/\s/g, ' ')).toBe('The last entry was 4/10 on Tue 17 Nov.')
  })

  it('tells a score confirmed inside the range, with its own date, instead of plotting it', () => {
    const recent: TimeWindow = { from: at(8, 0), to: NOW, startsAtFirstEntry: false }
    const [, home] = painSeries(observations, confirmations, 'shoulder:left', window, visits)
    const said = (audience: 'client' | 'therapist') => emptyAnswer({ earlier: home!, visits, window: recent, audience, clientName: 'Mira', now: NOW }).replace(/\s/g, ' ')
    expect(said('client')).toBe('You confirmed the 5/10 from Fri 13 Nov as still accurate at your visit on Mon 16 Nov.')
    expect(said('therapist')).toBe('Mira confirmed the 5/10 from Fri 13 Nov as still accurate at the visit on Mon 16 Nov.')
  })
})

describe('romGroups', () => {
  const measurement = (id: string, daysAgo: number, method: RomMeasurement['method'], degrees: number): RomMeasurement => ({
    id,
    clientId: 'c',
    therapistId: 't',
    recordedAt: iso(at(daysAgo)),
    movement: 'neck_rotation',
    side: 'left',
    degrees,
    method,
  })

  it('never mixes a goniometer reading with a visual estimate', () => {
    const groups = romGroups(
      [measurement('g1', 20, 'goniometer', 55), measurement('e1', 13, 'visual_estimate', 70), measurement('g2', 6, 'goniometer', 58)],
      window,
    )
    expect(groups.map((group) => group.method)).toEqual(['goniometer', 'visual_estimate'])
    for (const group of groups) expect(new Set(group.points.map((point) => point.method)).size).toBe(1)
    expect(groups[0]?.points.map((point) => point.degrees)).toEqual([55, 58])
  })
})
