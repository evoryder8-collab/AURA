/**
 * Pure helpers behind the progress charts. Every figure on the page (headline answer,
 * chart, summary, table) is read from the series these functions return, so they agree.
 */
import {
  areaSeries,
  isGap,
  movementLabel,
  movementPhrase,
  ROM_MOVEMENTS,
  SESSION_RESPONSE_LABEL,
  type Actor,
  type AreaKey,
  type AreaPoint,
  type ArrivalConfirmation,
  type CareObservation,
  type FollowUpResponse,
  type FunctionalGoal,
  type GoalScore,
  type MeasuredMovement,
  type ObservationSource,
  type RomMeasurement,
  type RomMethod,
  type RomMovement,
  type SessionResponse,
} from '@/domain/care'
import type { DemoAppointment, DemoTherapist } from '@/data/demo/model'
import { practiceDayStart } from '@/lib/dates/practice'
import { dayPhrase, fmtDay } from '@/lib/formatting/time'

export const DAY_MS = 86_400_000
/** A stretch longer than this with no entry is drawn as "No entries" and never bridged. */
export { GAP_DAYS } from '@/domain/care'

export type Audience = 'client' | 'therapist'

/** Each source has its own shape (and hue) so the chart reads without colour. */
export type Marker = 'circle-open' | 'diamond' | 'square' | 'triangle' | 'dot'

export const SOURCE_MARKER: Record<ObservationSource, Marker> = {
  home: 'circle-open',
  arrival: 'diamond',
  session: 'square',
  follow_up: 'triangle',
}

/** Keeps a figure and its unit (or a day and its month) on one line. */
export const nb = (text: string) => text.replace(/ /g, ' ')
export const outOf10 = (score: number) => `${score}/10`
export const round1 = (value: number) => Math.round(value * 10) / 10
/** The engine keeps range of motion on a 0 to 10 scale, where 10 is the typical range. */
export const percentOfTypical = (rom: number) => nb(`${Math.round(rom * 10)}%`)
export const plural = (count: number, one: string, many = `${one}s`) => nb(`${count} ${count === 1 ? one : many}`)
export const dayLabel = (at: number) => nb(fmtDay(at))

/** "today", "yesterday" or "on Sun 22 Nov", for the middle of a sentence. */
export const onDay = (at: number, now: number) => nb(dayPhrase(at, now))

export const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase() + text.slice(1)

// ---------- Visits and the time window ----------

export type Visit = {
  readonly id: string
  /** Start of the band: arrival check or booked start, whichever came first. */
  readonly at: number
  readonly end: number
  readonly therapistId: string
  readonly therapistName: string
}

export function completedVisits(
  appointments: readonly DemoAppointment[],
  therapists: readonly DemoTherapist[],
  clientId: string,
): Visit[] {
  return appointments
    .filter((appointment) => appointment.clientId === clientId && appointment.status === 'completed')
    .map((appointment) => {
      const starts = Date.parse(appointment.startsAt)
      const arrived = appointment.arrival ? Date.parse(appointment.arrival.completedAt) : starts
      const finished = appointment.session?.finishedAt
        ? Date.parse(appointment.session.finishedAt)
        : starts + appointment.durationMinutes * 60_000
      return {
        id: appointment.id,
        at: Math.min(starts, arrived),
        end: Math.max(finished, starts),
        therapistId: appointment.therapistId,
        therapistName: therapists.find((item) => item.id === appointment.therapistId)?.preferredName ?? 'Therapist',
      }
    })
    .sort((a, b) => a.at - b.at)
}

export type RangeKey = 'visits' | 'days30' | 'days90' | 'all'
/** How many visits the 'visits' range reaches back; the doctor report offers the same period. */
export const VISIT_RANGE_COUNT = 6

/** The range in the middle of a sentence. */
export const rangePhrase = (range: Exclude<RangeKey, 'visits'>, audience: Audience) =>
  range === 'all' ? (audience === 'client' ? 'since you started' : 'since the first entry') : `in the last ${nb(range === 'days30' ? '30 days' : '90 days')}`

export type TimeWindow = {
  readonly from: number
  readonly to: number
  /** True when the range reached back before anything was recorded and starts at the first entry. */
  readonly startsAtFirstEntry: boolean
}

/** Every range starts at a practice midnight, counted in calendar days, so the hour and a DST change never move it. */
export function rangeWindow(
  range: RangeKey,
  visits: readonly Visit[],
  firstRecordAt: number | undefined,
  now: number,
): TimeWindow {
  const first = firstRecordAt === undefined ? undefined : practiceDayStart(firstRecordAt)
  const sixth = visits.slice(-VISIT_RANGE_COUNT)[0]
  let from: number
  if (range === 'visits' && sixth) from = practiceDayStart(sixth.at)
  else if (range === 'days30') from = practiceDayStart(now, -30)
  else if (range === 'days90') from = practiceDayStart(now, -90)
  else from = first ?? practiceDayStart(now, -30)
  const startsAtFirstEntry = first !== undefined && from < first
  return { from: startsAtFirstEntry && first !== undefined ? first : from, to: now, startsAtFirstEntry }
}

export const inWindow = (at: number, window: TimeWindow) => at >= window.from && at <= window.to

// ---------- Gaps ----------

export type Gap = { readonly from: number; readonly to: number; readonly label: string; readonly trailing?: boolean }

/**
 * Stretches inside the window longer than `GAP_DAYS` without a single entry: before the
 * first, between two, and after the last. The chart never draws a line across one.
 */
export function findGaps(times: readonly number[], window: TimeWindow, label = 'No entries'): Gap[] {
  const sorted = times.filter((at) => inWindow(at, window)).sort((a, b) => a - b)
  const edges = [window.from, ...sorted, window.to]
  const gaps: Gap[] = []
  for (let index = 1; index < edges.length; index += 1) {
    const from = edges[index - 1] as number
    const to = edges[index] as number
    if (isGap(from, to)) gaps.push({ from, to, label, ...(index === edges.length - 1 ? { trailing: true } : {}) })
  }
  return gaps
}

/** Splits consecutive points into runs that a line may join: never across a gap. */
export function lineSegments<T extends { readonly at: number }>(points: readonly T[], gaps: readonly Gap[]): T[][] {
  const segments: T[][] = []
  let current: T[] = []
  for (const point of points) {
    const previous = current.at(-1)
    if (previous && gaps.some((gap) => gap.from < point.at && gap.to > previous.at)) {
      segments.push(current)
      current = []
    }
    current.push(point)
  }
  if (current.length) segments.push(current)
  return segments
}

// ---------- Pain: the headline series ----------

export type PainPoint = AreaPoint & {
  readonly key: string
  readonly at: number
  readonly recordedBy: Actor | undefined
  readonly visit: Visit | undefined
  /** "Still accurate" at a later arrival. An annotation on this point, never a second point. */
  readonly confirmations: ReadonlyArray<{ readonly at: number; readonly visit: Visit | undefined }>
}

export function painSeries(
  observations: readonly CareObservation[],
  confirmations: readonly ArrivalConfirmation[],
  area: AreaKey,
  window: TimeWindow,
  visits: readonly Visit[],
): PainPoint[] {
  const observationById = new Map(observations.map((observation) => [observation.id, observation]))
  const visitById = new Map(visits.map((visit) => [visit.id, visit]))
  const range = { from: new Date(window.from).toISOString(), to: new Date(window.to).toISOString() }
  return areaSeries(observations, confirmations, area, range).map((point) => ({
    ...point,
    key: `${point.observationId}|${point.area}`,
    at: Date.parse(point.observedAt),
    recordedBy: observationById.get(point.observationId)?.recordedBy,
    visit: point.appointmentId ? visitById.get(point.appointmentId) : undefined,
    confirmations: point.confirmedAt.map((item) => ({ at: Date.parse(item.at), visit: visitById.get(item.appointmentId) })),
  }))
}

/** The sentence under an empty range: the last entry before it, or the score that was confirmed inside it. */
export function emptyAnswer({
  earlier,
  visits,
  window,
  audience,
  clientName,
  now,
}: {
  readonly earlier: PainPoint
  readonly visits: readonly Visit[]
  readonly window: TimeWindow
  readonly audience: Audience
  readonly clientName: string
  readonly now: number
}): string {
  // A "still accurate" inside the window is told, never plotted: the score keeps its own date.
  const confirmed = earlier.confirmations.filter((item) => inWindow(item.at, window)).at(-1)
  if (!confirmed) return `The last entry was ${outOf10(earlier.pain)} ${onDay(earlier.at, now)}.`
  const place = visits.some((visit) => visit.id === confirmed.visit?.id) ? `at ${audience === 'client' ? 'your' : 'the'} visit` : 'at arrival'
  return `${audience === 'client' ? 'You' : clientName} confirmed the ${outOf10(earlier.pain)} from ${dayLabel(earlier.at)} as still accurate ${place} ${onDay(confirmed.at, now)}.`
}

// ---------- Therapist measures ----------

export type Measured<T> = T & { readonly at: number }

const MOVEMENT_ORDER = Object.keys(ROM_MOVEMENTS) as RomMovement[]
const METHOD_ORDER: readonly RomMethod[] = ['goniometer', 'visual_estimate']

export type RomGroup = {
  readonly key: string
  readonly measured: MeasuredMovement
  readonly method: RomMethod
  readonly typicalDegrees: number
  readonly points: ReadonlyArray<Measured<RomMeasurement>>
}

/** Only like with like: one group per movement, side and method. Methods are never mixed. */
export function romGroups(items: readonly RomMeasurement[], window: TimeWindow): RomGroup[] {
  const groups = new Map<string, Array<Measured<RomMeasurement>>>()
  for (const item of items) {
    const at = Date.parse(item.recordedAt)
    if (!inWindow(at, window)) continue
    const key = `${item.movement}|${item.side}|${item.method}`
    groups.set(key, [...(groups.get(key) ?? []), { ...item, at }])
  }
  return [...groups.entries()]
    .map(([key, points]) => {
      const sample = points[0] as RomMeasurement
      return {
        key,
        measured: sample,
        method: sample.method,
        typicalDegrees: ROM_MOVEMENTS[sample.movement].typicalDegrees,
        points: points.sort((a, b) => a.at - b.at),
      }
    })
    .sort(
      (a, b) =>
        MOVEMENT_ORDER.indexOf(a.measured.movement) - MOVEMENT_ORDER.indexOf(b.measured.movement) ||
        a.measured.side.localeCompare(b.measured.side) ||
        METHOD_ORDER.indexOf(a.method) - METHOD_ORDER.indexOf(b.method),
    )
}

/** Everyday words for the client, the professional term for the therapist. */
export const romTitle = (group: Pick<RomGroup, 'measured'>, audience: Audience) =>
  audience === 'client' ? movementPhrase(group.measured) : movementLabel(group.measured)

// ---------- Client goals and the day after ----------

export type GoalSeries = { readonly goal: FunctionalGoal; readonly scores: ReadonlyArray<Measured<GoalScore>> }

/** Goals for the chosen area first, then the rest; active goals before paused or achieved ones. */
export function goalSeries(
  goals: readonly FunctionalGoal[],
  scores: readonly GoalScore[],
  clientId: string,
  area: AreaKey | undefined,
  window: TimeWindow,
): GoalSeries[] {
  const rank = (goal: FunctionalGoal) => (goal.area === area ? 0 : 2) + (goal.status === 'active' ? 0 : 1)
  return goals
    .filter((goal) => goal.clientId === clientId)
    .sort((a, b) => rank(a) - rank(b) || a.createdAt.localeCompare(b.createdAt))
    .map((goal) => ({
      goal,
      scores: scores
        .filter((score) => score.goalId === goal.id && score.clientId === clientId)
        .map((score) => ({ ...score, at: Date.parse(score.recordedAt) }))
        .filter((score) => inWindow(score.at, window))
        .sort((a, b) => a.at - b.at),
    }))
}

export type DayAfter = { readonly visit: Visit; readonly response: Measured<FollowUpResponse> | undefined }

/** One row per visit in the window, with the next-day reply when there was one. */
export function dayAfterSeries(
  followUps: readonly FollowUpResponse[],
  visits: readonly Visit[],
  window: TimeWindow,
): DayAfter[] {
  return visits
    .filter((visit) => inWindow(visit.at, window))
    .map((visit) => {
      const response = followUps
        .filter((item) => item.appointmentId === visit.id)
        .sort((a, b) => a.respondedAt.localeCompare(b.respondedAt))
        .at(-1)
      return { visit, response: response ? { ...response, at: Date.parse(response.respondedAt) } : undefined }
    })
}

export const responseLabel = (response: SessionResponse) => SESSION_RESPONSE_LABEL[`${response}`]
export const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : '0')
