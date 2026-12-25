/**
 * What the progress page says, in plain words. Every headline is worded here from the same series the
 * charts draw, so a sentence and its picture cannot disagree. It says what was recorded, never why.
 */
import {
  areaKeyLabel,
  CHANGE_PERCENT,
  CHANGE_POINTS,
  changePhrase,
  getRegion,
  OBSERVATION_SOURCE_LABEL,
  painTrend,
  parseAreaKey,
  type AreaKey,
  type StiffnessAssessment,
  type ThenNow,
  type TrendMeasure,
} from '@/domain/care'
import { practiceDayStart } from '@/lib/dates/practice'
import { daysBetween, fmtDate, fmtDay, fmtTime, unbroken } from '@/lib/formatting/time'
import { lowerFirst, type Audience, type DayAfter, type PainPoint, type RangeKey } from './model'

export type Answer = { readonly headline: string; readonly detail: string }

/** "13 October": the year only matters in the tables. */
export const longDate = (at: number | string) => unbroken(fmtDate(at).replace(/ \d{4}$/, ''))

// ---------- Areas ----------

export type SideGroup = { readonly key: AreaKey; readonly areas: readonly AreaKey[]; readonly label: string }

/** Both sides under one name when `signature` says they were recorded alike from first to last; the order of `areas` is kept. */
export function groupSides(areas: readonly AreaKey[], signature: (area: AreaKey) => string): SideGroup[] {
  const groups: SideGroup[] = []
  for (const area of areas) {
    if (groups.some((group) => group.areas.includes(area))) continue
    const parsed = parseAreaKey(area)
    const twin = areas.find((other) => other !== area && parsed && parseAreaKey(other)?.region === parsed.region && signature(other) === signature(area))
    groups.push(twin && parsed ? { key: area, areas: [area, twin], label: getRegion(parsed.region).plural } : { key: area, areas: [area], label: areaKeyLabel(area) })
  }
  return groups
}

/** The stiffness to show beside a story: its own area where that was assessed, otherwise the area assessed most often. */
export function stiffnessFor(items: readonly StiffnessAssessment[], areas: readonly AreaKey[]): { readonly group: SideGroup; readonly items: readonly StiffnessAssessment[] } | null {
  const of = (area: AreaKey) => items.filter((item) => item.area === area).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
  const groups = groupSides([...new Set(items.map((item) => item.area))], (area) => of(area).map((item) => `${item.recordedAt}=${item.stiffness}`).join())
  const group = groups.find(({ areas: assessed }) => assessed.some((area) => areas.includes(area))) ?? groups.sort((a, b) => of(b.key).length - of(a.key).length)[0]
  return group ? { group, items: of(group.key) } : null
}

// ---------- Range ----------

export const RANGE_LABEL: Record<Exclude<RangeKey, 'visits'>, string> = { all: 'Since start', days90: '90 days', days30: '30 days' }

/** Only the ranges that would leave something out: one that shows the same as "Since start" is not a choice. */
export function rangeChoices(firstRecordAt: number | undefined, now: number): Array<keyof typeof RANGE_LABEL> {
  const reaches = (days: number) => firstRecordAt !== undefined && firstRecordAt < practiceDayStart(now, -days)
  return ['all', ...(reaches(90) ? (['days90'] as const) : []), ...(reaches(30) ? (['days30'] as const) : [])]
}

// ---------- Headlines ----------

const shown = (point: ThenNow['first']) => (point.degrees === undefined ? `${point.value}` : `${point.degrees}°`)

/** Where a series stands against where it began: "Down from 7 to 2", "About the same at 7", "4 out of 10". */
export function standing(trend: ThenNow): string {
  const [then, now] = [shown(trend.first), shown(trend.latest)]
  if (trend.count === 1) return `${now}${trend.measure === 'movement' ? '' : ' out of 10'}`
  if (trend.direction !== 'same') return changePhrase(trend)
  return then === now ? `About the same at ${now}` : `About the same, ${then} then and ${now} now`
}

/** "Lower back, down from 7 to 2", "Stiffness, about the same at 7", "Neck, 4 out of 10". */
export const headline = (subject: string, trend: ThenNow) => `${subject}, ${lowerFirst(standing(trend))}`

export function painAnswer(label: string, points: readonly PainPoint[]): Answer | null {
  const trend = painTrend(points)
  if (!trend) return null
  const since = longDate(trend.first.at)
  const detail =
    trend.count === 1
      ? `Recorded once, on ${since}`
      : trend.direction !== 'same'
        ? `${Math.abs(trend.change)} points ${trend.direction} since ${since}`
        : `${trend.count} entries ${trend.lowest === trend.highest ? `all at ${trend.latest.value}` : `between ${unbroken(`${trend.lowest} and ${trend.highest}`)}`} since ${since}`
  return { headline: headline(label, trend), detail }
}

export const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1)

/** Which way a measure went, in the word people use for it. */
const WAY: Record<TrendMeasure, { readonly lower: string; readonly higher: string }> = {
  pain: { lower: 'down', higher: 'up' },
  stiffness: { lower: 'down', higher: 'up' },
  movement: { lower: 'less far', higher: 'further' },
  ease: { lower: 'harder', higher: 'easier' },
}

/**
 * How a measure went from the first to the latest, which the numbers side by side cannot say: "down over 8 visits"
 * and "One rise on the way". `values` are the numbers as they are shown, oldest first.
 */
export function course(trend: ThenNow, values: readonly number[], noun: 'visit' | 'rating', times = values.length): { readonly went: string; readonly aside: string | null } {
  if (trend.count === 1) return { went: noun === 'visit' ? 'recorded once' : 'rated once', aside: null }
  const count = unbroken(`${times} ${noun}s`)
  const every = times === 1 ? `within one ${noun}` : `at ${times === 2 ? `both ${noun}s` : `all ${count}`}`
  if (trend.direction === 'same') {
    const [low, high] = [Math.min(...values), Math.max(...values)].map((value) => `${value}${trend.measure === 'movement' ? '°' : ''}`)
    const range = unbroken(`${low} and ${high}`)
    const steady = trend.highest - trend.lowest < (trend.measure === 'movement' ? CHANGE_PERCENT : CHANGE_POINTS)
    return steady
      ? { went: `about the same ${every}`, aside: low === high ? `${low} each time` : `Between ${range}` }
      : { went: 'back near where it began', aside: `Between ${range} over ${count}` }
  }
  // A turn is a stretch the other way, however many entries it takes.
  const against = trend.direction === 'lower' ? 1 : -1
  let turns = 0
  let turned = false
  values.slice(1).forEach((value, index) => {
    const step = Math.sign(value - (values[index] ?? value)) * against
    if (step > 0 && !turned) turns += 1
    if (step !== 0) turned = step > 0
  })
  const turn = trend.direction === 'lower' ? 'rise' : 'dip'
  return {
    went: `${WAY[trend.measure][trend.direction]} ${times === 1 ? every : `over ${count}`}`,
    aside: turns === 1 ? `One ${turn} on the way` : turns > 1 ? `${turns} ${turn}s on the way` : values.length > 2 ? 'Step by step' : null,
  }
}

/** How many days hold these records: one visit can measure the same thing twice. */
export const visitCount = (items: ReadonlyArray<{ readonly recordedAt: string }>) => new Set(items.map((item) => practiceDayStart(Date.parse(item.recordedAt)))).size

const WORDS = { better: 'Better', same: 'About the same', worse: 'Worse' } as const
const all = (count: number) => (count === 2 ? 'both' : `all ${['three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][count - 3] ?? count}`)

/** "Better on all four", or "Better on 3 of 4, about the same on 1". Measures recorded once have no "then" and are not counted. */
export function tracksHeadline(trends: readonly ThenNow[]): string {
  const compared = trends.filter((trend) => trend.count > 1)
  if (compared.length === 0) return 'Recorded once so far'
  // Most first; between equals a change comes before none.
  const counts = (['better', 'worse', 'same'] as const)
    .map((way) => ({ way, count: compared.filter((trend) => trend.polarity === way).length }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count)
  const [lead, ...rest] = counts as [(typeof counts)[number], ...typeof counts]
  if (rest.length === 0) return compared.length === 1 ? WORDS[lead.way] : `${WORDS[lead.way]} on ${all(compared.length)}`
  return [`${WORDS[lead.way]} on ${lead.count} of ${compared.length}`, ...rest.map(({ way, count }) => `${lowerFirst(WORDS[way])} on ${count}`)].join(', ')
}

/** The day after each visit, counted over the visits that got a reply; null when none did. */
export function dayAfterAnswer(rows: readonly DayAfter[]): Answer | null {
  const replies = rows.flatMap((row) => (row.response ? [row.response.response] : []))
  const total = replies.length
  const missing = rows.length - total
  if (total === 0) return null
  const counts = (['better', 'same', 'worse'] as const)
    .map((way) => ({ way, count: replies.filter((value) => (value > 0 ? 'better' : value < 0 ? 'worse' : 'same') === way).length }))
    .sort((a, b) => b.count - a.count)
  const [lead, ...rest] = counts as [(typeof counts)[number], ...typeof counts]
  const others = [
    ...rest.filter(({ count }) => count > 0).map(({ way, count }) => `${lowerFirst(WORDS[way])} ${unbroken(`after ${count}`)}`),
    ...(missing > 0 ? [`no reply ${unbroken(`after ${missing}`)}`] : []),
  ].join(', ')
  return {
    headline: `${WORDS[lead.way]} the next day after ${lead.count < total ? `${lead.count} of ${total} visits` : total === 1 ? 'the visit' : `${all(total)} visits`}`,
    detail: others ? capital(others) : 'Every visit has a reply',
  }
}

/** "Further in 1 of 2 movements", for several at once. */
export function movementHeadline(movements: ReadonlyArray<{ readonly trend: ThenNow }>): string {
  const further = movements.filter(({ trend }) => trend.polarity === 'better').length
  const less = movements.filter(({ trend }) => trend.polarity === 'worse').length
  const of = (count: number) => (count === movements.length ? `${all(count)} movements` : `${count} of ${movements.length} movements`)
  if (further > 0) return `Further in ${of(further)}${less > 0 ? `, less in ${less}` : ''}`
  if (less > 0) return `Less far in ${of(less)}`
  return `About the same in ${all(movements.length)} movements`
}

// ---------- One entry, told in a line ----------

/** Who recorded an entry, and where in their care: "You logged this at home", "Pratana recorded this during your visit". */
export function entrySource(point: PainPoint, audience: Audience, recorder: string | null): string {
  if (!recorder) return OBSERVATION_SOURCE_LABEL[point.source]
  const therapist = point.visit && point.visit.therapistName !== recorder ? point.visit.therapistName : null
  switch (point.source) {
    case 'home':
      return `${recorder} logged this at home`
    case 'arrival':
      return `${recorder} recorded this on arrival${therapist ? `, with ${therapist}` : ''}`
    case 'session':
      return `${recorder} recorded this during ${audience === 'client' ? 'your' : 'the'} visit${therapist ? ` with ${therapist}` : ''}`
    case 'follow_up':
      return `${recorder} replied the day after ${therapist ? `seeing ${therapist}` : 'the visit'}`
  }
}

/** "Latest entry, yesterday at 18:40" at rest; the entry's own day while another one is read. */
export function entryWhen(at: number, latest: boolean, now: number): string {
  const time = unbroken(`at ${fmtTime(at)}`)
  const day = unbroken(fmtDay(at))
  if (!latest) return `${day} ${time}`
  const days = daysBetween(at, now)
  return `Latest entry, ${days <= 0 ? `today ${time}` : days === 1 ? `yesterday ${time}` : `${days} days ago, ${day}`}`
}

// ---------- The order of the answers ----------

export type AnswerKey = 'tracks' | 'response' | 'goals' | 'movement' | 'stiffness'

/**
 * The answers in reading order, for one column on a phone and two equal ones beside each other. Tracks and
 * movement stand tall, the rest are of one height, so like pairs with like; whoever is left over takes a row.
 */
export function arrange(present: ReadonlySet<AnswerKey>, movements = 1): Array<{ readonly key: AnswerKey; readonly wide: boolean }> {
  const rest = (['response', 'stiffness', 'goals', 'movement'] as const).filter((key) => present.has(key))
  const odd = rest.length % 2 === 1
  const pair = (keys: readonly AnswerKey[]) => keys.map((key, index) => ({ key, wide: keys.length % 2 === 1 && index === keys.length - 1 }))
  if (!present.has('tracks')) return pair(rest)
  if (present.has('movement') && movements > 2) return [{ key: 'tracks', wide: true }, ...pair(rest.filter((key) => key !== 'movement')), { key: 'movement', wide: true }]
  if (present.has('movement') && (odd || movements > 1)) return pair(['tracks', 'movement', ...rest.filter((key) => key !== 'movement')])
  if (rest.length === 1) return pair(['tracks', ...rest])
  return [{ key: 'tracks', wide: true }, ...pair(rest)]
}
