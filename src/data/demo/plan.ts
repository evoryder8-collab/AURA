/**
 * Fills the practice around the stories: which regular comes on which day, and when. Pure and
 * deterministic: the same opening moment always gives the same weeks.
 */
import { BOOKING_WINDOW_DAYS, CLOSING_MINUTES, OPENING_MINUTES, SLOT_STEP_MINUTES } from '@/features/visits/slots'
import { REGULARS, type Regular } from './regulars'
import { DEMO_CLIENT_IDS } from './people'

/** Visits on one working day; today gets at least one more than the fewest. */
export const FEWEST_A_DAY = 3
const USUAL_A_DAY = 4
export const MOST_A_DAY = 5
/** How far back the regulars' records reach. */
export const FIRST_DAY = -28
/** The last day a client can book. */
export const LAST_DAY = BOOKING_WINDOW_DAYS - 1
/** Wrapping up after a session, before the demo may call it finished. */
export const WRAP_UP_MINUTES = 5
/** Room every day ahead keeps for the booking flow: two starts for the longest service. */
const LONGEST_SERVICE = 90
const FREE_STARTS = 2
/** On a later day an untouched booking returns two weeks on, so two bookings of one client stay this close together. */
const FARTHEST_PAIR = 8

type Span = { start: number; end: number }
/** One therapist's working days, as days from today, with the time already held on each. */
export type Diary = { therapistId: string; clientIds: readonly string[]; days: ReadonlyMap<number, readonly Span[]> }
export type PlannedVisit = { regular: Regular; therapistId: string; day: number; minutes: number; kind: 'history' | 'booking' }

const STARTS = Array.from({ length: (CLOSING_MINUTES - OPENING_MINUTES) / SLOT_STEP_MINUTES }, (_, index) => OPENING_MINUTES + index * SLOT_STEP_MINUTES)
const freeStarts = (held: readonly Span[], length: number, from: number, until: number) =>
  STARTS.filter((start) => start >= from && start + length <= until && !held.some((span) => start < span.end && span.start < start + length))

/** `nowMinutes` is the practice clock; `aheadFrom` the time today before which a therapist takes no new booking. */
export function planRegulars(diaries: readonly Diary[], nowMinutes: number, aheadFrom: (therapistId: string) => number): PlannedVisit[] {
  const planned: PlannedVisit[] = []
  const held = new Map(diaries.map(({ therapistId, days }) => [therapistId, new Map([...days].map(([day, spans]) => [day, [...spans]]))]))
  const visitsOf = (regular: Regular) => planned.filter((visit) => visit.regular === regular)

  /** Lower comes first: the usual day of the week, then someone not planned yet, then whoever has waited longest. */
  const turn = (regular: Regular, day: number, kind: PlannedVisit['kind']): number | null => {
    const rhythm = regular.everyWeeks * 7
    const visits = visitsOf(regular)
    const nearest = Math.min(...visits.map((visit) => Math.abs(visit.day - day)))
    if (nearest < rhythm) return null
    if (kind === 'booking' && visits.some((visit) => visit.kind === 'booking' && Math.abs(visit.day - day) > FARTHEST_PAIR)) return null
    return nearest === rhythm ? -2 : nearest === Infinity ? -1 : rhythm / nearest
  }

  const add = ({ therapistId, clientIds }: Diary, day: number, kind: PlannedVisit['kind']): boolean => {
    const spans = held.get(therapistId)?.get(day) ?? []
    const from = day === 0 && kind === 'booking' ? Math.max(nowMinutes + 1, aheadFrom(therapistId)) : OPENING_MINUTES
    const until = day === 0 && kind === 'history' ? nowMinutes - WRAP_UP_MINUTES : CLOSING_MINUTES
    const waiting = REGULARS.filter(({ key }) => clientIds.includes(DEMO_CLIENT_IDS[key]))
      .flatMap((regular) => {
        const order = turn(regular, day, kind)
        return order === null ? [] : [{ regular, order }]
      })
      .sort((a, b) => a.order - b.order)
    for (const { regular } of waiting) {
      const length = (regular.duration ?? 60) + (kind === 'history' ? (regular.extra ?? 0) : 0)
      const minutes = freeStarts(spans, length, from, until)
        .sort((a, b) => Math.abs(a - regular.prefers) - Math.abs(b - regular.prefers))
        .find((start) => day <= 0 || freeStarts([...spans, { start, end: start + length }], LONGEST_SERVICE, OPENING_MINUTES, CLOSING_MINUTES).length >= FREE_STARTS)
      if (minutes === undefined) continue
      spans.push({ start: minutes, end: minutes + length })
      planned.push({ regular, therapistId, day, minutes, kind })
      return true
    }
    return false
  }

  /** Today shows a day under way: someone finished and someone still ahead, as far as the clock allows. */
  const today = (diary: Diary, spans: readonly Span[], wanted: number) => {
    const share = (nowMinutes - OPENING_MINUTES) / (CLOSING_MINUTES - OPENING_MINUTES)
    while (spans.length < MOST_A_DAY) {
      const over = spans.filter(({ end }) => end <= nowMinutes).length
      const missing = over === 0 ? 'history' : over === spans.length ? 'booking' : null
      if (spans.length >= wanted && !missing) return
      const kind = missing ?? (over < Math.round(wanted * share) ? 'history' : 'booking')
      if (add(diary, 0, kind)) continue
      if (spans.length >= wanted || !add(diary, 0, kind === 'history' ? 'booking' : 'history')) return
    }
  }

  // Outwards from today, so a shortage of people shows weeks away and not in the week everyone looks at.
  const outwards = Array.from({ length: LAST_DAY - FIRST_DAY + 1 }, (_, index) => FIRST_DAY + index).sort((a, b) => Math.abs(a) - Math.abs(b) || b - a)
  for (const wanted of [FEWEST_A_DAY, USUAL_A_DAY]) {
    for (const day of outwards) {
      for (const diary of diaries) {
        const spans = held.get(diary.therapistId)?.get(day)
        if (!spans) continue
        if (day === 0) today(diary, spans, wanted + 1)
        else while (spans.length < wanted && add(diary, day, day < 0 ? 'history' : 'booking'));
      }
    }
  }
  return planned.sort((a, b) => a.day - b.day || a.minutes - b.minutes)
}
