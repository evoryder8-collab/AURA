import { describe, expect, it } from 'vitest'
import { areaSeries, easeTrend, movementTrend, painTrend, stiffnessTrend } from '@/domain/care'
import { addDays, availableStarts, startProblem, weekdayOf, zonedParts, zonedTimeToUtc } from '@/features/visits/slots'
import { daysBetween, PRACTICE_TIME_ZONE } from '@/lib/formatting/time'
import { createDemoState, DEMO_CLIENT_IDS, DEMO_THERAPIST_IDS, refreshPassedBookings } from './fixtures'
import type { DemoState } from './model'
import { clientObservations, isUpcoming, nextAppointment, practiceOverview, therapistAppointments } from './selectors'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const { mira, noa, lena, jonas, theo } = DEMO_CLIENT_IDS
const pratana = DEMO_THERAPIST_IDS.amara
const wassana = DEMO_THERAPIST_IDS.sora

const practice = (dayKey: string, minutes: number) => zonedTimeToUtc(dayKey, minutes, PRACTICE_TIME_ZONE)
const clock = (dayKey: string, hour: number, minute = 0) => [dayKey, practice(dayKey, hour * 60 + minute)] as const

/** An ordinary week, a year's end, a month's end and the days around both daylight-saving changes. */
const DAYS = [
  ['2026-11-23', 7],
  ['2026-12-30', 4],
  ['2027-02-27', 3],
  ['2026-03-27', 4],
  ['2026-10-23', 4],
].flatMap(([from, days]) =>
  Array.from({ length: Number(days) }, (_, index) => new Date(Date.parse(`${from}T00:00:00Z`) + index * DAY).toISOString().slice(0, 10)),
)
/** Every hour and a half of a day, starting half an hour later each day so that every half hour gets its turn. */
const openings = (dayKey: string) => Array.from({ length: 16 }, (_, index) => practice(dayKey, 7 + (DAYS.indexOf(dayKey) % 3) * 30 + index * 90))

/** Every booking rule, checked the way a real booking is: working day, opening hours, nobody in two places at once. */
function brokenRules(state: DemoState): string[] {
  return state.appointments
    .filter((item) => item.status !== 'cancelled')
    .flatMap((item) => {
      const local = zonedParts(item.startsAt, PRACTICE_TIME_ZONE)
      const problem = startProblem({
        dayKey: local.dayKey,
        minutes: local.minutes,
        durationMinutes: item.durationMinutes,
        // Opening hours fall within one UTC date, so only visits on the same date can overlap.
        busy: state.appointments.filter(
          (other) => other.startsAt.slice(0, 10) === item.startsAt.slice(0, 10) && other.id !== item.id && (other.therapistId === item.therapistId || other.clientId === item.clientId),
        ),
        now: Date.parse(item.startsAt) - 1,
        timeZone: PRACTICE_TIME_ZONE,
        workingDays: state.therapists.find((therapist) => therapist.id === item.therapistId)?.workingDays ?? [],
      })
      return problem ? [`${item.id} ${local.dayKey} ${problem}`] : []
    })
}

/** People come about once a week. Lena's flare-up brings her twice, and the walkthrough fixes Mira's and Noa's dates. */
function tooClose(state: DemoState): string[] {
  return state.clients.flatMap(({ id }) => {
    if (id === mira) return []
    const days = state.appointments
      .filter((item) => item.clientId === id && item.status !== 'cancelled')
      .map((item) => daysBetween(0, item.startsAt))
      .sort((a, b) => a - b)
    const [visits, stretch] = id === lena ? [2, 7] : [1, 5]
    // Day 0 was a Thursday, so this numbers the calendar's Monday to Sunday weeks.
    const week = (day: number) => Math.floor((day + 3) / 7)
    return days
      .filter((day, index) => {
        const next = days[index + visits] ?? Infinity
        return next - day < stretch || (id !== noa && week(next) === week(day))
      })
      .map((day) => `${id} comes too often from ${new Date(day * DAY).toISOString().slice(0, 10)}`)
  })
}

/** A busy practice with room left: how full each working day is, a week back and as far ahead as a client can book. */
function wrongDays(state: DemoState, therapistId: string, now: number): string[] {
  const workingDays = state.therapists.find((item) => item.id === therapistId)?.workingDays ?? []
  const visits = therapistAppointments(state, therapistId)
  const { dayKey: today, minutes } = zonedParts(now, PRACTICE_TIME_ZONE)
  return Array.from({ length: 21 }, (_, index) => addDays(today, index - 7))
    .filter((dayKey) => workingDays.includes(weekdayOf(dayKey)))
    .flatMap((dayKey) => {
      const that = visits.filter((item) => zonedParts(item.startsAt, PRACTICE_TIME_ZONE).dayKey === dayKey)
      const wrong = [that.length < (dayKey === today ? 4 : 3) || that.length > 5 ? `${that.length} visits` : '']
      if (dayKey === today) {
        const done = that.filter((item) => item.status === 'completed').length
        // An hour's visit and its wrap-up fit by 10:05; the last hour that can still be booked starts at 17:00.
        if (minutes >= 10 * 60 + 5 && done === 0) wrong.push('nobody finished yet')
        if (minutes < 17 * 60 && done === that.length) wrong.push('nobody still ahead')
      } else if (dayKey > today) {
        const free = availableStarts({ dayKey, durationMinutes: 90, busy: that, now, timeZone: PRACTICE_TIME_ZONE, workingDays })
        if (free.length < 2) wrong.push(`${free.length} free starts`)
      }
      return wrong.filter(Boolean).map((what) => `${therapistId} ${dayKey}: ${what}`)
    })
}

describe('the demo week, whenever it is opened', { timeout: 60_000 }, () => {
  it.each(DAYS)('is a believable, bookable practice at sixteen moments of %s', (dayKey) => {
    const problems: string[] = []
    const note = (now: number, what: string) => problems.push(`${new Date(now).toISOString()} ${what}`)
    for (const now of openings(dayKey)) {
      const state = createDemoState(new Date(now))
      brokenRules(state).forEach((line) => note(now, line))
      tooClose(state).forEach((line) => note(now, line))
      for (const therapistId of [pratana, wassana]) wrongDays(state, therapistId, now).forEach((line) => note(now, line))

      // Noa is next; once her 90 minutes no longer fit today, at most one last visit comes before her.
      const upcoming = therapistAppointments(state, pratana).filter((item) => isUpcoming(item, now))
      const noaFits = zonedParts(now, PRACTICE_TIME_ZONE).minutes < 16 * 60
      if (upcoming[0]?.clientId !== noa && (noaFits || upcoming[1]?.clientId !== noa)) note(now, `Pratana's next visit is ${upcoming[0]?.clientId}`)

      // Nothing recorded lies ahead of the moment the demo is opened.
      if (state.appointments.some((item) => item.session?.finishedAt && Date.parse(item.session.finishedAt) > now)) note(now, 'a finished visit is still ahead')
      if ([...state.observations.map((item) => item.recordedAt), ...state.followUps.map((item) => item.respondedAt), ...state.goalScores.map((item) => item.recordedAt)].some((at) => Date.parse(at) > now)) note(now, 'an entry is dated ahead')
    }
    expect(problems).toEqual([])
  })

  it('shows Pratana a day already under way before noon: one visit finished, Noa next, others after', () => {
    const [, now] = clock('2026-11-24', 11, 10)
    const today = therapistAppointments(createDemoState(new Date(now)), pratana).filter((item) => zonedParts(item.startsAt, PRACTICE_TIME_ZONE).dayKey === '2026-11-24')
    expect(today.map((item) => item.status)).toEqual(['completed', 'confirmed', 'confirmed', 'confirmed', 'confirmed'])
    expect(today.slice(1).map((item) => item.clientId)).toEqual([noa, lena, jonas, theo])
  })

  it.each(DAYS)('has the same people in need of attention throughout %s', (dayKey) => {
    const reasons = (now: number, therapistId: string) =>
      practiceOverview(createDemoState(new Date(now)), therapistId, now).clients.flatMap((item) => (item.attention ? [`${item.client.preferredName} ${item.attention.kind}`] : []))
    for (const now of openings(dayKey).filter((_, index) => index % 5 === 0)) {
      expect(reasons(now, pratana)).toEqual(['Lena higher_since_visit', 'Clara worse_next_day', 'Mira high_at_each_visit'])
      expect(reasons(now, wassana)).toEqual(['Lena higher_since_visit', 'Clara worse_next_day', 'Mira high_at_each_visit', 'Elias quiet_before_visit'])
    }
  })
})

describe('coming back to a saved demo', () => {
  const friday = practice('2026-11-20', 8 * 60)

  it.each([1, 3, 4, 8, 13, 14, 15, 40, 200])('after %i days keeps a legal week with Noa next and nothing left behind', (days) => {
    const saved = createDemoState(new Date(friday))
    for (const hour of [0, 5, 9]) {
      const now = friday + days * DAY + hour * HOUR
      const loaded = refreshPassedBookings(saved, new Date(now))
      const today = zonedParts(now, PRACTICE_TIME_ZONE).dayKey
      expect([...brokenRules(loaded), ...tooClose(loaded).filter((line) => !line.startsWith(noa))]).toEqual([])
      expect(loaded.appointments.filter((item) => item.status === 'confirmed' && zonedParts(item.startsAt, PRACTICE_TIME_ZONE).dayKey < today)).toEqual([])
      expect(loaded.appointments).toHaveLength(saved.appointments.length)
      const next = therapistAppointments(loaded, pratana).find((item) => isUpcoming(item, now))
      expect({ days, hour, next: next?.clientId, ahead: Date.parse(next?.startsAt ?? '') > now }).toEqual({ days, hour, next: noa, ahead: true })
      expect(refreshPassedBookings(loaded, new Date(now))).toBe(loaded)
    }
  })

  it('brings a visit that only fills the week back at the same weekday and time two weeks on', () => {
    const saved = createDemoState(new Date(friday))
    const back = friday + 4 * DAY
    const loaded = refreshPassedBookings(saved, new Date(back))
    const moved = saved.appointments
      .filter((item) => item.id.includes('-next-') && Date.parse(item.startsAt) < back - DAY)
      .map((item) => (Date.parse(loaded.appointments.find(({ id }) => id === item.id)?.startsAt ?? '') - Date.parse(item.startsAt)) / DAY)
    expect(moved.length).toBeGreaterThan(5)
    expect(new Set(moved)).toEqual(new Set([14]))
  })
})

describe('the people', () => {
  const now = practice('2026-11-23', 8 * 60)
  const state = createDemoState(new Date(now))

  it('are all invented, all labelled synthetic, with a recorded figure for both therapists', () => {
    expect(state.clients.every((client) => client.synthetic && client.email.endsWith('.invalid') && client.phone === '+00 000 000 0000')).toBe(true)
    expect(new Set(state.clients.map((client) => client.username)).size).toBe(state.clients.length)
    for (const therapist of state.therapists) {
      const figures = new Set(state.clients.filter((client) => therapist.assignedClientIds.includes(client.id)).map((client) => client.figure))
      expect(figures).toEqual(new Set(['female', 'male']))
    }
  })

  it('gives Noa ten weeks from 7 to 2 with one flare-up, and the same direction in every measure', () => {
    const observations = clientObservations(state, noa)
    const pain = areaSeries(observations, [], 'lower_back:centre')
    expect(painTrend(pain)).toMatchObject({ first: { value: 7 }, latest: { value: 2 }, highest: 7, polarity: 'better' })
    // The flare-up: back at 7 after having come down to 4.
    const flare = pain.findIndex((point, index) => index > 5 && point.pain === 7)
    expect(pain[flare - 1]?.pain).toBe(4)
    expect(state.appointments.filter((item) => item.clientId === noa && item.status === 'completed')).toHaveLength(8)
    const latest = observations.filter((item) => item.source === 'home').at(-1)
    expect(latest?.note).toBe('Gardened for an hour, only a little sore when bending down.')
    expect(zonedParts(latest?.observedAt ?? now, PRACTICE_TIME_ZONE)).toMatchObject({ dayKey: '2026-11-22', minutes: 18 * 60 + 20 })

    const mine = <T extends { clientId: string }>(items: T[]) => items.filter((item) => item.clientId === noa)
    expect(stiffnessTrend(mine(state.stiffness))).toMatchObject({ first: { value: 8 }, latest: { value: 3 } })
    expect(movementTrend(mine(state.rom))).toMatchObject({ first: { degrees: 28 }, latest: { degrees: 55 } })
    expect(easeTrend(mine(state.goalScores))).toMatchObject({ first: { value: 2 }, latest: { value: 8 } })
    expect(mine(state.followUps).map((item) => item.response)).toEqual([1, 1, 1, 1, 2, 0, 1])
  })

  it('leaves Jonas with a first visit booked and nothing recorded', () => {
    expect(nextAppointment(state.appointments.filter((item) => item.clientId === jonas), now)?.sessionType).toBe('First visit')
    const about = [state.observations, state.stiffness, state.rom, state.goals, state.goalScores, state.followUps, state.bonusCredits, state.notes, state.confirmations]
    expect(about.flat().filter((item) => item.clientId === jonas)).toEqual([])
  })

  it('gives small extra care on some visits only', () => {
    const minutes = state.bonusCredits.map((credit) => credit.minutes)
    expect(Math.max(...minutes)).toBeLessThanOrEqual(12)
    expect(minutes.filter((value) => value > 0).length).toBeLessThan(minutes.length / 2)
  })
})
