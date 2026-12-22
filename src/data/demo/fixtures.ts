import { addMinutes } from 'date-fns'
import {
  painEntriesFromSelections,
  type ArrivalConfirmation,
  type BonusCredit,
  type CareObservation,
  type FollowUpResponse,
  type GoalScore,
  type RomMeasurement,
  type StiffnessAssessment,
} from '@/domain/care'
import {
  addDays,
  CLOSING_MINUTES,
  OPENING_MINUTES,
  overlaps,
  SLOT_STEP_MINUTES,
  startProblem,
  weekdayOf,
  zonedParts,
  zonedTimeToUtc,
} from '@/features/visits/slots'
import { daysBetween, PRACTICE_TIME_ZONE } from '@/lib/formatting/time'
import type { DemoAppointment, DemoState, DemoTherapist } from './model'
import { createDemoClients, createDemoTherapists } from './people'
import { BOOKINGS, GOALS, HOME_LOGS, NOTES, VISITS, type BookingSpec } from './story'

export { createDemoTherapists, DEMO_CLIENT_IDS, DEMO_THERAPIST_IDS } from './people'

const iso = (date: Date) => date.toISOString()
const localMinutes = (at: number | string) => zonedParts(at, PRACTICE_TIME_ZONE).minutes
const localDay = (at: number | string) => zonedParts(at, PRACTICE_TIME_ZONE).dayKey

/** Wall-clock time in the practice zone, `day` days after the practice day of `now`. */
const practiceClock = (now: Date) => {
  const today = localDay(now.getTime())
  return (day: number, minutes: number) => new Date(zonedTimeToUtc(addDays(today, day), minutes, PRACTICE_TIME_ZONE))
}

const SLOT_GRID = Array.from(
  { length: (CLOSING_MINUTES - OPENING_MINUTES) / SLOT_STEP_MINUTES },
  (_, index) => OPENING_MINUTES + index * SLOT_STEP_MINUTES,
)

type Wish = { therapistId: string; clientId: string; day: number; minutes: number; durationMinutes: number }

/** Time a finished visit really took, so the next one never starts while it ran over. */
const heldMinutes = (item: DemoAppointment) => Math.max(item.durationMinutes, item.session?.summary?.actualMinutes ?? 0)
/** Wrapping up after a session, before the demo may call it finished. */
const WRAP_UP_MINUTES = 5

/**
 * Seeds every visit by the rules a booking must follow: the first start that `startProblem` accepts
 * against the visits already seeded for the same therapist or client. The wished time comes first,
 * then later and earlier times that day, then the same on the next day: a later day for a booking,
 * which must start after `now`; an earlier one for history, which must be over by `now`.
 */
function seedStart(input: {
  wish: Wish
  kind: 'booking' | 'history'
  now: number
  seeded: readonly DemoAppointment[]
  therapists: readonly DemoTherapist[]
}): { day: number; startsAt: Date } {
  const { wish, kind, now } = input
  const today = localDay(now)
  const workingDays = input.therapists.find((therapist) => therapist.id === wish.therapistId)?.workingDays ?? []
  const busy = input.seeded
    .filter((item) => item.therapistId === wish.therapistId || item.clientId === wish.clientId)
    .map((item) => ({ ...item, durationMinutes: heldMinutes(item) }))
  const times = [wish.minutes, ...SLOT_GRID.filter((minutes) => minutes > wish.minutes), ...SLOT_GRID.filter((minutes) => minutes < wish.minutes)]
  for (let step = 0; step < 21; step += 1) {
    const day = wish.day + (kind === 'booking' ? step : -step)
    const dayKey = addDays(today, day)
    const startOf = (minutes: number) => zonedTimeToUtc(dayKey, minutes, PRACTICE_TIME_ZONE)
    const minutes = times.find(
      (candidate) =>
        !startProblem({
          dayKey,
          minutes: candidate,
          durationMinutes: wish.durationMinutes,
          busy,
          now: kind === 'booking' ? now : -Infinity,
          timeZone: PRACTICE_TIME_ZONE,
          workingDays,
        }) &&
        (kind === 'booking' || startOf(candidate) + (wish.durationMinutes + WRAP_UP_MINUTES) * 60_000 <= now),
    )
    if (minutes !== undefined) return { day, startsAt: new Date(startOf(minutes)) }
  }
  throw new Error(`No opening for the seeded visit on day ${wish.day}.`)
}

const sessionName = (minutes: number) =>
  minutes >= 90 ? 'Deep restorative massage' : minutes >= 75 ? 'Longer massage' : minutes <= 45 ? 'Focused session' : 'Therapeutic massage'

/** Noa's visit starts from the half hour after next; it no longer fits today from 16:00 on. */
const nextHalfHour = (now: number) => Math.floor(localMinutes(now) / 30) * 30 + 60
const LAST_START_MINUTES = CLOSING_MINUTES - 90

/** Days from today to the therapist's `workday`-th working day; 0 is the first one with time left on it. */
function workdayOffset(now: number, workingDays: readonly number[], workday: number): number {
  const today = localDay(now)
  let day = nextHalfHour(now) > LAST_START_MINUTES ? 1 : 0
  for (let left = workday; ; day += 1) {
    if (!workingDays.includes(weekdayOf(addDays(today, day)))) continue
    if (left === 0) return day
    left -= 1
  }
}

export function createDemoState(now: Date = new Date()): DemoState {
  const nowMs = now.getTime()
  const therapists = createDemoTherapists()
  const at = practiceClock(now)
  const clients = createDemoClients(iso(at(-90, 9 * 60)), iso(at(-3, 9 * 60)))

  const observations: CareObservation[] = []
  const goalScores: GoalScore[] = []
  const goalOf = (clientId: string) => GOALS.find((goal) => goal.clientId === clientId)?.id

  for (const home of HOME_LOGS) {
    const observedAt = iso(at(home.day, home.hour * 60 + (home.minute ?? 0)))
    const goalId = goalOf(home.clientId)
    const rated = home.goal !== undefined && goalId ? { goalId, score: home.goal } : undefined
    observations.push({
      id: `obs-${home.key}`,
      clientId: home.clientId,
      source: 'home',
      observedAt,
      recordedAt: iso(addMinutes(new Date(observedAt), 2)),
      recordedBy: { role: 'client', id: home.clientId },
      entries: painEntriesFromSelections(home.pain),
      ...(home.note ? { note: home.note } : {}),
      ...(rated ? { goalScores: [rated] } : {}),
    })
    if (rated) {
      goalScores.push({ id: `goal-score-${home.key}`, ...rated, clientId: home.clientId, recordedAt: observedAt, source: 'home', observationId: `obs-${home.key}` })
    }
  }

  const appointments: DemoAppointment[] = []
  const confirmations: ArrivalConfirmation[] = []
  const stiffness: StiffnessAssessment[] = []
  const rom: RomMeasurement[] = []
  const followUps: FollowUpResponse[] = []
  const bonusCredits: BonusCredit[] = []
  const seed = (wish: Wish, kind: 'booking' | 'history') => seedStart({ wish, kind, now: nowMs, seeded: appointments, therapists })
  const seededVisits = new Map<string, { startsAt: Date; finishedAt: Date }>()
  /** A time `minutes` after a seeded visit started or finished, so notes and goals follow the visit. */
  const visitTime = (key: string, edge: 'startsAt' | 'finishedAt', minutes = 0) => {
    const visit = seededVisits.get(key)
    if (!visit) throw new Error(`Unknown seeded visit ${key}.`)
    return iso(addMinutes(visit[edge], minutes))
  }

  for (const visit of VISITS) {
    const appointmentId = `appointment-${visit.key}`
    const booked = visit.duration ?? 60
    const actual = visit.actual ?? booked
    const { clientId, therapistId } = visit
    const { day, startsAt } = seed(
      { therapistId, clientId, day: visit.day, minutes: (visit.hour ?? 10) * 60, durationMinutes: Math.max(booked, actual) },
      'history',
    )
    seededVisits.set(visit.key, { startsAt, finishedAt: addMinutes(startsAt, actual) })
    const arrivalAt = iso(addMinutes(startsAt, -6))
    const finishedAt = iso(addMinutes(startsAt, actual))
    let arrivalObservationId: string | undefined
    if (visit.arrival) {
      arrivalObservationId = `obs-${visit.key}-arrival`
      observations.push({
        id: arrivalObservationId,
        clientId,
        source: 'arrival',
        observedAt: arrivalAt,
        recordedAt: arrivalAt,
        recordedBy: { role: 'client', id: clientId },
        appointmentId,
        entries: painEntriesFromSelections(visit.arrival),
      })
    }
    for (const { observationKey, area } of visit.confirm ?? []) {
      confirmations.push({ id: `confirm-${visit.key}-${area}`, clientId, appointmentId, observationId: `obs-${observationKey}`, area, confirmedAt: arrivalAt })
    }
    for (const [area, value] of visit.stiffness ?? []) {
      stiffness.push({ id: `stiffness-${visit.key}-${area}`, clientId, appointmentId, therapistId, recordedAt: finishedAt, area, stiffness: value })
    }
    for (const measured of visit.rom ?? []) {
      rom.push({ id: `rom-${visit.key}-${measured.movement}`, clientId, appointmentId, therapistId, recordedAt: iso(addMinutes(startsAt, 4)), ...measured, method: 'goniometer' })
    }
    const goalId = goalOf(clientId)
    if (visit.goal !== undefined && goalId) {
      goalScores.push({ id: `goal-score-${visit.key}`, goalId, clientId, recordedAt: arrivalAt, score: visit.goal, source: 'arrival' })
    }
    const followAt = at(day + 1, 9 * 60 + 10)
    // A reply due later today has not been written yet.
    if (visit.followUp && followAt.getTime() <= nowMs) {
      const { response, pain, note } = visit.followUp
      const observationId = `obs-${visit.key}-follow`
      observations.push({
        id: observationId,
        clientId,
        source: 'follow_up',
        observedAt: iso(followAt),
        recordedAt: iso(followAt),
        recordedBy: { role: 'client', id: clientId },
        appointmentId,
        entries: painEntriesFromSelections(pain),
        ...(note ? { note } : {}),
      })
      followUps.push({ id: `follow-${visit.key}`, clientId, appointmentId, respondedAt: iso(followAt), response, observationId, ...(note ? { note } : {}) })
    }
    const extra = Math.max(0, actual - booked)
    bonusCredits.push({
      id: `bonus-${appointmentId}`,
      appointmentId,
      clientId,
      therapistId,
      minutes: extra,
      bookedMinutes: booked,
      actualMinutes: actual,
      visitDate: iso(startsAt),
      confirmedAt: finishedAt,
    })
    appointments.push({
      id: appointmentId,
      clientId,
      therapistId,
      startsAt: iso(startsAt),
      durationMinutes: booked,
      sessionType: visit.sessionType ?? sessionName(booked),
      status: 'completed',
      intakeStatus: 'complete',
      room: 'Garden room',
      arrival: { completedAt: arrivalAt, ...(arrivalObservationId ? { observationId: arrivalObservationId } : {}) },
      session: { startedAt: iso(startsAt), finishedAt, summary: { bookedMinutes: booked, actualMinutes: actual, extraMinutes: extra } },
    })
  }

  const wishedStart = (booking: BookingSpec): { day: number; minutes: number } => {
    const wished = booking.at
    if ('day' in wished) return wished
    const workingDays = therapists.find((therapist) => therapist.id === booking.therapistId)?.workingDays ?? []
    if ('soon' in wished) {
      const day = workdayOffset(nowMs, workingDays, 0)
      return { day, minutes: day === 0 ? nextHalfHour(nowMs) : OPENING_MINUTES }
    }
    if ('workday' in wished) return { day: workdayOffset(nowMs, workingDays, wished.workday), minutes: wished.minutes }
    const noa = appointments.find((item) => item.id === 'appointment-noa-today')
    if (!noa) throw new Error('Noa’s visit is seeded first.')
    return { day: daysBetween(nowMs, noa.startsAt), minutes: localMinutes(noa.startsAt) + noa.durationMinutes + wished.afterNoa }
  }
  for (const booking of BOOKINGS) {
    const { id, clientId, therapistId, duration } = booking
    const { startsAt } = seed({ clientId, therapistId, durationMinutes: duration, ...wishedStart(booking) }, 'booking')
    appointments.push({
      id,
      clientId,
      therapistId,
      startsAt: iso(startsAt),
      durationMinutes: duration,
      sessionType: booking.sessionType ?? sessionName(duration),
      status: 'confirmed',
      intakeStatus: clients.find((client) => client.id === clientId)?.intakeStatus ?? 'complete',
      room: 'Garden room',
    })
  }

  return {
    therapists,
    clients,
    appointments,
    observations,
    confirmations,
    stiffness,
    rom,
    goals: GOALS.map(({ since, ...goal }) => ({ ...goal, createdAt: visitTime(since, 'startsAt') })),
    goalScores,
    followUps,
    bonusCredits,
    notes: NOTES.map(({ after, minutes, ...note }) => {
      const writtenAt = visitTime(after, 'finishedAt', minutes)
      return { ...note, createdAt: writtenAt, updatedAt: writtenAt, appointmentId: `appointment-${after}` }
    }),
    reports: [],
    auditEvents: [],
    photos: [],
  }
}

/** The bookings that fill the working week, as opposed to the few the walkthrough counts on. */
const FILLS_THE_WEEK = new Set(BOOKINGS.filter(({ at }) => 'workday' in at || 'afterNoa' in at).map(({ id }) => id))
const REPEAT_DAYS = 14

/**
 * The story's upcoming bookings are placed around the day the demo was first opened. On load, each one
 * from an earlier practice day with nothing done for it (still confirmed, no arrival, no session, and no
 * log, confirmation, assessment, follow-up, credit or note pointing at it) comes round again: a
 * walkthrough booking takes its slot in today's story, and one that only fills the week returns at the
 * same weekday and time two weeks on, so the days between keep their shape. Either way it takes the next
 * opening when that slot is taken. A booking still ahead keeps its time, unless it only fills the week and
 * a walkthrough booking needs the slot. An upcoming booking a record never had is added.
 * Nothing else moves: history, clients, consents and notes stay exactly as saved.
 */
export function refreshPassedBookings(saved: DemoState, now: Date): DemoState {
  const nowMs = now.getTime()
  const today = localDay(nowMs)
  const pointedAt = new Set(
    [saved.observations, saved.confirmations, saved.stiffness, saved.rom, saved.followUps, saved.bonusCredits, saved.notes]
      .flat()
      .map((record) => record.appointmentId),
  )
  const untouched = (item: DemoAppointment) => item.status === 'confirmed' && !item.arrival && !item.session && !pointedAt.has(item.id)
  // Only a booking from an earlier day: one missed today stays where it was, so Today and Visits tell the truth.
  const passed = (item: DemoAppointment) => untouched(item) && localDay(item.startsAt) < today
  const yields = (item: DemoAppointment) => FILLS_THE_WEEK.has(item.id) && untouched(item)
  const clash = (a: DemoAppointment, b: DemoAppointment) =>
    a.id !== b.id &&
    (a.therapistId === b.therapistId || a.clientId === b.clientId) &&
    overlaps(
      Date.parse(a.startsAt),
      Date.parse(a.startsAt) + a.durationMinutes * 60_000,
      Date.parse(b.startsAt),
      Date.parse(b.startsAt) + b.durationMinutes * 60_000,
    )

  const story = createDemoState(now)
  let appointments = saved.appointments
  const placeAt = (booking: DemoAppointment, wished: string, seeded: readonly DemoAppointment[]) => {
    const { startsAt } = seedStart({
      wish: { ...booking, day: daysBetween(nowMs, wished), minutes: localMinutes(wished) },
      kind: 'booking',
      now: nowMs,
      seeded: seeded.filter((item) => item.id !== booking.id),
      therapists: story.therapists,
    })
    const placed = { ...booking, startsAt: iso(startsAt) }
    appointments = appointments.some((item) => item.id === booking.id)
      ? appointments.map((item) => (item.id === booking.id ? placed : item))
      : [...appointments, placed]
    return placed
  }

  const upcoming = story.appointments.filter((item) => item.status === 'confirmed')
  const placed: DemoAppointment[] = []
  for (const booking of upcoming.filter((item) => !FILLS_THE_WEEK.has(item.id))) {
    const kept = appointments.find((item) => item.id === booking.id)
    // A booking an older build never seeded is added; appointments are never deleted, only cancelled.
    const missing = !kept && saved.clients.some((client) => client.id === booking.clientId)
    if (missing || (kept && passed(kept))) placed.push(placeAt(booking, booking.startsAt, appointments.filter((item) => !yields(item))))
  }
  for (const booking of upcoming.filter((item) => FILLS_THE_WEEK.has(item.id))) {
    const kept = appointments.find((item) => item.id === booking.id)
    if (!kept) {
      if (saved.clients.some((client) => client.id === booking.clientId)) placeAt(booking, booking.startsAt, appointments)
    } else if (passed(kept)) {
      const days = REPEAT_DAYS * Math.ceil((daysBetween(kept.startsAt, nowMs) + 1) / REPEAT_DAYS)
      placeAt(kept, iso(new Date(zonedTimeToUtc(addDays(localDay(kept.startsAt), days), localMinutes(kept.startsAt), PRACTICE_TIME_ZONE))), appointments)
    } else if (yields(kept) && placed.some((item) => clash(item, kept))) {
      placeAt(kept, kept.startsAt, appointments)
    }
  }
  return appointments === saved.appointments ? saved : { ...saved, appointments }
}
