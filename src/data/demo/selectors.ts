import {
  areaKey,
  areaKeyLabel,
  areaPoints,
  areaSeries,
  attentionRank,
  attentionReason,
  bonusSummary,
  CHANGE_POINTS,
  classifyVisits,
  finishSummary,
  getRegion,
  latestByArea,
  leftRunning,
  painTrend,
  parseAreaKey,
  sessionPainPoints,
  updatesBetween,
  visitMeasures,
  type AreaKey,
  type AreaPoint,
  type AttentionReason,
  type CareObservation,
  type ThenNow,
} from '@/domain/care'
import { inWindow, type TimeWindow } from '@/features/progress/model'
import { practiceDayStart } from '@/lib/dates/practice'
import { daysBetween } from '@/lib/formatting/time'
import { healthDataShared } from '@/lib/security/demoConsent'
import type { DemoAppointment, DemoClient, DemoState } from './model'
import { clientsAssignedToTherapist } from './team'

const time = (iso: string) => new Date(iso).getTime()
const ACTIVE: ReadonlySet<DemoAppointment['status']> = new Set(['confirmed', 'pending', 'requested'])

export const getClient = (state: Pick<DemoState, 'clients'>, clientId: string | null | undefined) =>
  state.clients.find((client) => client.id === clientId)

export const getTherapist = (state: Pick<DemoState, 'therapists'>, therapistId: string | null | undefined) =>
  state.therapists.find((therapist) => therapist.id === therapistId)

export const getAppointment = (state: Pick<DemoState, 'appointments'>, appointmentId: string | null | undefined) =>
  state.appointments.find((appointment) => appointment.id === appointmentId)

export function clientAppointments(state: Pick<DemoState, 'appointments'>, clientId: string) {
  return state.appointments
    .filter((appointment) => appointment.clientId === clientId)
    .sort((a, b) => time(a.startsAt) - time(b.startsAt))
}

export function therapistAppointments(state: Pick<DemoState, 'appointments'>, therapistId: string) {
  return state.appointments
    .filter((appointment) => appointment.therapistId === therapistId)
    .sort((a, b) => time(a.startsAt) - time(b.startsAt))
}

/**
 * The therapist's working list: a visit whose booked time is not over, or a session they started and
 * have not finished, however late, so they can return to it. A finished session is never upcoming.
 */
export function isUpcoming(appointment: DemoAppointment, now: number) {
  if (!ACTIVE.has(appointment.status)) return false
  if (appointment.session) return !appointment.session.finishedAt
  return time(appointment.startsAt) + appointment.durationMinutes * 60_000 > now
}

/**
 * A session timer nobody stopped: far past its booked length, and either still running or stopped but not yet corrected.
 * Null for every other visit, an ordinary overrun included.
 */
export function timerLeftRunning(appointment: DemoAppointment, now: number) {
  const session = appointment.session
  if (!session || appointment.status === 'completed') return null
  const until = session.finishedAt ?? new Date(now).toISOString()
  // A device clock behind the recorded start is not a forgotten timer.
  if (time(until) < time(session.startedAt)) return null
  const summary = session.summary ?? finishSummary(session.startedAt, until, appointment.durationMinutes)
  return leftRunning(summary) ? { minutes: summary.actualMinutes, startedAt: session.startedAt, stopped: Boolean(session.finishedAt) } : null
}

/** A visit still ahead of the client: booked, its session not yet started, and its booked time not over. */
export const isAhead = (appointment: DemoAppointment, now: number) => !appointment.session && isUpcoming(appointment, now)

/** The client's next visit; a visit whose session has started is already under way or behind them. */
export function nextAppointment(appointments: readonly DemoAppointment[], now: number) {
  return appointments.find((appointment) => isAhead(appointment, now))
}

/** The next-day follow-up stays open on the visit day and the two practice days after it. */
const FOLLOW_UP_DAYS = 2

/** A finished visit from the last few practice days that the client has not answered yet. */
export function followUpOpen(state: Pick<DemoState, 'followUps'>, appointment: DemoAppointment, now: number) {
  if (!appointment.session?.finishedAt) return false
  const days = daysBetween(appointment.startsAt, now)
  return days >= 0 && days <= FOLLOW_UP_DAYS && !state.followUps.some((item) => item.appointmentId === appointment.id)
}

/** The client's last visit that happened before this one, with any therapist. */
export function previousVisit(state: Pick<DemoState, 'appointments'>, appointment: DemoAppointment) {
  return clientAppointments(state, appointment.clientId)
    .filter((item) => item.status === 'completed' && time(item.startsAt) < time(appointment.startsAt))
    .at(-1)
}

export function clientObservations(state: Pick<DemoState, 'observations'>, clientId: string): CareObservation[] {
  return state.observations.filter((observation) => observation.clientId === clientId)
}

/**
 * What the client reported since their previous visit, for the therapist preview. Capped at the visit's
 * end, not at the screen's clock: no log is ever dated ahead, and a per-minute clock would hide one
 * saved seconds ago in another tab.
 */
export function preVisitUpdates(state: DemoState, appointment: DemoAppointment) {
  const previous = previousVisit(state, appointment)
  const since = previous?.session?.finishedAt ?? previous?.startsAt
  const until = new Date(time(appointment.startsAt) + appointment.durationMinutes * 60_000).toISOString()
  return updatesBetween(clientObservations(state, appointment.clientId), since, until)
}

/** The areas with discomfort the visit screens show; a 0/10 still counts in the Recovery Index. */
export function sessionPointsFor(state: DemoState, appointment: DemoAppointment) {
  const previous = previousVisit(state, appointment)
  return sessionPainPoints({
    observations: clientObservations(state, appointment.clientId),
    confirmations: state.confirmations.filter((item) => item.clientId === appointment.clientId),
    appointmentId: appointment.id,
    appointmentStartsAt: appointment.arrival?.completedAt ?? appointment.startsAt,
    arrivalCompleted: Boolean(appointment.arrival),
    ...(previous ? { previousVisitAt: previous.session?.finishedAt ?? previous.startsAt } : {}),
  }).filter((point) => point.pain > 0)
}

/** What the client wrote for their therapist at this arrival, with or without a score. */
export const arrivalWords = ({ arrival }: DemoAppointment) => (arrival?.note ? { note: arrival.note, observedAt: arrival.completedAt } : undefined)

export function clientBonus(state: Pick<DemoState, 'bonusCredits'>, clientId: string) {
  return bonusSummary(state.bonusCredits, clientId)
}

/** Completed visits as the care domain reads them, oldest first. */
const completedVisitRefs = (state: Pick<DemoState, 'appointments'>, clientId: string) =>
  clientAppointments(state, clientId)
    .filter((appointment) => appointment.status === 'completed')
    .map((appointment) => ({
      id: appointment.id,
      startsAt: appointment.arrival?.completedAt ?? appointment.startsAt,
      endedAt: appointment.session?.finishedAt ?? appointment.startsAt,
      arrivalCompleted: Boolean(appointment.arrival),
    }))

/** One row of measures per completed visit and the pattern they show; only the visits inside `window` when one is given. */
export function clientRecovery(state: DemoState, clientId: string, window?: TimeWindow) {
  const all = visitMeasures({
    visits: completedVisitRefs(state, clientId),
    observations: clientObservations(state, clientId),
    confirmations: state.confirmations.filter((item) => item.clientId === clientId),
    stiffness: state.stiffness.filter((item) => item.clientId === clientId),
    rom: state.rom.filter((item) => item.clientId === clientId),
    goalScores: state.goalScores.filter((item) => item.clientId === clientId),
  })
  const measures = window ? all.filter((measure) => inWindow(Date.parse(measure.observedAt), window)) : all
  return { measures, result: classifyVisits(measures) }
}

/** How far back a summary's "then" may lie. */
export const SUMMARY_DAYS = 90
/** An area not reported for a month before the newest entry is no longer the story. */
const STORY_DAYS = 30

export type ClientSummary = {
  readonly client: DemoClient
  /** False while the client keeps health details private; everything recorded is then left out below. */
  readonly healthShared: boolean
  /** The area the client's record is mostly about at the moment. */
  readonly area: AreaKey | null
  /** "Lower back", or "Ankles and feet" when both sides carry the same story. */
  readonly areaLabel: string | null
  /** Then and now for `area` over the last `SUMMARY_DAYS`. */
  readonly trend: ThenNow | null
  readonly series: AreaStory['series']
  /** `area` when the last visit ended against its latest entry since; null when nothing came after that visit. */
  readonly sinceVisit: ThenNow | null
  readonly lastRecordedAt: string | null
  readonly nextVisit: DemoAppointment | null
  /** The last completed visit, with any therapist. */
  readonly lastVisit: DemoAppointment | null
  /** Completed visits, with any therapist. */
  readonly visitCount: number
  readonly attention: AttentionReason | null
}

/**
 * Among areas reported lately, the one recorded most often; then the higher score, then the newer entry.
 * When it shares its latest entry with an area that scored higher there, that one leads.
 */
function storyArea(points: readonly AreaPoint[]): AreaKey | null {
  const newest = Math.max(...points.map((point) => time(point.observedAt)))
  const areas = new Map<AreaKey, { count: number; latest: AreaPoint }>()
  for (const point of points) areas.set(point.area, { count: (areas.get(point.area)?.count ?? 0) + 1, latest: point })
  const lately = [...areas.values()]
    .filter(({ latest }) => newest - time(latest.observedAt) <= STORY_DAYS * 86_400_000)
    .sort((a, b) => b.count - a.count || b.latest.pain - a.latest.pain || time(b.latest.observedAt) - time(a.latest.observedAt))
  const sameEntry = lately.filter(({ latest }) => latest.observedAt === lately[0]?.latest.observedAt)
  return sameEntry.sort((a, b) => b.latest.pain - a.latest.pain)[0]?.latest.area ?? null
}

/** What a client's record is about right now: the reason to look at it, if any, and the one area to lead with. */
function clientStory(state: DemoState, clientId: string, now: number) {
  const observations = clientObservations(state, clientId).filter((item) => time(item.observedAt) <= now)
  const confirmations = state.confirmations.filter((item) => item.clientId === clientId)
  const points = areaPoints(observations, confirmations)
  const attention = attentionReason({
    visits: completedVisitRefs(state, clientId),
    observations,
    confirmations,
    followUps: state.followUps.filter((item) => item.clientId === clientId),
    nextVisitAt: nextAppointment(clientAppointments(state, clientId), now)?.startsAt,
    now,
  })
  // The area a reason names is the one to show, so a screen never talks about two places at once.
  const area = attention && 'area' in attention ? attention.area : storyArea(points)
  return { observations, confirmations, points, attention, area }
}

/** The area the client's own screens lead with: the same one `clientSummary` gives their therapist. */
export const mainArea = (state: DemoState, clientId: string, now: number): AreaKey | null => clientStory(state, clientId, now).area

/** One area, how it went, and the scores behind it: what the client's screens and their therapist's both open with. */
export type AreaStory = {
  /** Both sides when every score was alike. */
  readonly areas: readonly AreaKey[]
  /** "Lower back", or "Ankles and feet" for both sides. */
  readonly label: string
  /** Then and now over the last `SUMMARY_DAYS`. */
  readonly trend: ThenNow
  /** The scores behind `trend`, oldest first, as the charts take them: milliseconds and a score, no notes. */
  readonly series: ReadonlyArray<{ readonly at: number; readonly value: number }>
}

function storyOf({ observations, confirmations, area }: ReturnType<typeof clientStory>, now: number): AreaStory | null {
  const parsed = area && parseAreaKey(area)
  if (!area || !parsed) return null
  const range = { from: new Date(practiceDayStart(now, -SUMMARY_DAYS)).toISOString(), to: new Date(now).toISOString() }
  const pointsOf = (key: AreaKey) => areaSeries(observations, confirmations, key, range)
  const seriesOf = (key: AreaKey) => pointsOf(key).map((point) => ({ at: time(point.observedAt), value: point.pain }))
  const trend = painTrend(pointsOf(area))
  if (!trend) return null
  const series = seriesOf(area)
  const twin = parsed.side === 'centre' ? null : areaKey(parsed.region, parsed.side === 'left' ? 'right' : 'left')
  const both = twin && JSON.stringify(seriesOf(twin)) === JSON.stringify(series)
  return { areas: both ? [area, twin] : [area], label: both ? getRegion(parsed.region).plural : areaKeyLabel(area), trend, series }
}

/** The client's own story. It is their record, so whether they share it plays no part here; `clientSummary` checks that. */
export const areaStory = (state: DemoState, clientId: string, now: number): AreaStory | null => storyOf(clientStory(state, clientId, now), now)

/**
 * One client at a glance, for the therapist's screens. It holds scores, dates and rule-based reasons only,
 * never a note, and nothing recorded while the client keeps health details private.
 */
export function clientSummary(state: DemoState, clientId: string, now: number): ClientSummary | null {
  const client = getClient(state, clientId)
  if (!client) return null
  const visits = completedVisitRefs(state, clientId)
  const lastVisit = visits.at(-1)
  const base = {
    client,
    nextVisit: nextAppointment(clientAppointments(state, clientId), now) ?? null,
    lastVisit: getAppointment(state, lastVisit?.id) ?? null,
    visitCount: visits.length,
  }
  if (!healthDataShared(client)) {
    return { ...base, healthShared: false, area: null, areaLabel: null, trend: null, series: [], sinceVisit: null, lastRecordedAt: null, attention: null }
  }
  const found = clientStory(state, clientId, now)
  const { observations, confirmations, points, attention, area } = found
  const story = storyOf(found, now)
  const before = area && lastVisit && latestByArea(observations, confirmations, lastVisit.endedAt).get(area)
  const after = area && story && lastVisit && areaSeries(observations, confirmations, area).findLast((point) => time(point.observedAt) > time(lastVisit.endedAt))
  return {
    ...base,
    healthShared: true,
    area,
    areaLabel: story?.label ?? (area && areaKeyLabel(area)),
    trend: story?.trend ?? null,
    series: story?.series ?? [],
    sinceVisit: before && after ? painTrend([before, after]) : null,
    lastRecordedAt: points.at(-1)?.observedAt ?? null,
    attention,
  }
}

export type PracticeOverview = {
  /** Every assigned client, the one who deserves attention first at the top. */
  readonly clients: readonly ClientSummary[]
  /** Clients by their main area, then against now. `noComparison`: fewer than two entries, or not shared. */
  readonly counts: { readonly better: number; readonly same: number; readonly higher: number; readonly noComparison: number }
}

/** The practice in words. The rule stands in the sentence, so no row below can seem to contradict it. */
export function practiceWords({ better, same, higher, noComparison }: PracticeOverview['counts']) {
  const compared = better + same + higher
  const be = (count: number) => (count === 1 ? 'is' : 'are')
  return {
    compared,
    better: `of ${compared} ${be(better)} ${CHANGE_POINTS} or more points lower`,
    rest: [
      same ? `${same} within ${CHANGE_POINTS - 1} point` : '',
      higher ? `${higher} higher by ${CHANGE_POINTS} or more` : '',
      noComparison ? `${noComparison} without a comparison yet` : '',
    ].filter(Boolean),
  }
}

const nextVisitTime = ({ nextVisit }: ClientSummary) => (nextVisit ? time(nextVisit.startsAt) : Number.MAX_SAFE_INTEGER)

/** The therapist's clients, ordered by attention reason, then by who comes next, then by name. */
export function practiceOverview(state: DemoState, therapistId: string, now: number): PracticeOverview {
  const clients = clientsAssignedToTherapist(state, therapistId)
    .flatMap((client) => clientSummary(state, client.id, now) ?? [])
    .sort(
      (a, b) =>
        attentionRank(a.attention) - attentionRank(b.attention) || nextVisitTime(a) - nextVisitTime(b) || a.client.displayName.localeCompare(b.client.displayName),
    )
  const counts = { better: 0, same: 0, higher: 0, noComparison: 0 }
  for (const { trend } of clients) {
    if (!trend || trend.count < 2) counts.noComparison += 1
    else counts[trend.polarity === 'worse' ? 'higher' : trend.polarity] += 1
  }
  return { clients, counts }
}
