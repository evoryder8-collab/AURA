import type { AreaPoint } from './observations'
import { ROM_MOVEMENTS, type GoalScore, type RomMeasurement, type StiffnessAssessment } from './types'

/** `pain`, `stiffness` and `ease` are 0 to 10 scores; `movement` is a percentage of the typical range. */
export type TrendMeasure = 'pain' | 'stiffness' | 'movement' | 'ease'
export type TrendDirection = 'lower' | 'higher' | 'same'
export type TrendPolarity = 'better' | 'worse' | 'same'

/** A 0 to 10 score moves by a point from one day to the next with nothing behind it, so two points is the smallest difference called a change. */
export const CHANGE_POINTS = 2
/** Two readings of the same movement by hand can differ by about 5°, so less than a tenth of the typical range is not called a change. */
export const CHANGE_PERCENT = 10

export type TrendPoint = {
  readonly at: string
  readonly value: number
  /** Movement only: the angle behind the percentage. */
  readonly degrees?: number
}

/** Then and now for one series: what was recorded first, what was recorded last, and how they compare. */
export type ThenNow = {
  readonly measure: TrendMeasure
  /** How many entries stand behind the comparison; with one there is no "then" yet. */
  readonly count: number
  readonly first: TrendPoint
  readonly latest: TrendPoint
  readonly lowest: number
  readonly highest: number
  /** Latest minus first, in the units of `value`. */
  readonly change: number
  readonly direction: TrendDirection
  readonly polarity: TrendPolarity
}

const LOWER_IS_BETTER: ReadonlySet<TrendMeasure> = new Set(['pain', 'stiffness'])

/**
 * The one then-and-now calculation every screen uses. Pass the entries inside the window that is shown;
 * null when there are none.
 */
export function thenNow(measure: TrendMeasure, points: readonly TrendPoint[]): ThenNow | null {
  const sorted = [...points].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  const first = sorted[0]
  const latest = sorted.at(-1)
  if (!first || !latest) return null
  const values = sorted.map((point) => point.value)
  const change = latest.value - first.value
  const threshold = measure === 'movement' ? CHANGE_PERCENT : CHANGE_POINTS
  const direction = Math.abs(change) < threshold ? 'same' : change < 0 ? 'lower' : 'higher'
  return {
    measure,
    count: sorted.length,
    first,
    latest,
    lowest: Math.min(...values),
    highest: Math.max(...values),
    change,
    direction,
    polarity: direction === 'same' ? 'same' : (direction === 'lower') === LOWER_IS_BETTER.has(measure) ? 'better' : 'worse',
  }
}

/** One area's scores, as `areaSeries` returns them. */
export const painTrend = (points: readonly AreaPoint[]) =>
  thenNow('pain', points.map((point) => ({ at: point.observedAt, value: point.pain })))

/** One area's stiffness by palpation. */
export const stiffnessTrend = (items: readonly StiffnessAssessment[]) =>
  thenNow('stiffness', items.map((item) => ({ at: item.recordedAt, value: item.stiffness })))

/** One movement, on one side, measured with one method. */
export const movementTrend = (items: readonly RomMeasurement[]) =>
  thenNow(
    'movement',
    items.map((item) => ({
      at: item.recordedAt,
      value: Math.round((item.degrees / ROM_MOVEMENTS[item.movement].typicalDegrees) * 100),
      degrees: item.degrees,
    })),
  )

/** One goal's ease: 0 is not possible, 10 is easy. */
export const easeTrend = (scores: readonly GoalScore[]) =>
  thenNow('ease', scores.map((score) => ({ at: score.recordedAt, value: score.score })))

// Movement is spoken of in the degrees that were measured, never in the percentage used to compare it.
const shown = (point: TrendPoint) => (point.degrees === undefined ? `${point.value}` : `${point.degrees}°`)

/** "Down from 7 to 2", "Up from 28° to 55°", "About the same" or "Recorded once". */
export function changePhrase(trend: ThenNow): string {
  if (trend.count === 1) return 'Recorded once'
  if (trend.direction === 'same') return 'About the same'
  return `${trend.direction === 'lower' ? 'Down' : 'Up'} from ${shown(trend.first)} to ${shown(trend.latest)}`
}

/**
 * "5 points lower", "27° further", "About the same" or "Recorded once". It stands beside both numbers, so a score that
 * moved by one point says "1 point lower" and never "About the same"; it still does not count as a change.
 */
export function changeAmount(trend: ThenNow): string {
  const { first, latest, change } = trend
  if (trend.count === 1 || !change) return changePhrase(trend)
  if (first.degrees !== undefined && latest.degrees !== undefined) {
    return trend.direction === 'same' ? changePhrase(trend) : `${Math.abs(latest.degrees - first.degrees)}° ${trend.direction === 'lower' ? 'less' : 'further'}`
  }
  return `${Math.abs(change)} ${Math.abs(change) === 1 ? 'point' : 'points'} ${change < 0 ? 'lower' : 'higher'}`
}

export type TrendVoice = 'client' | 'therapist'

const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase() + text.slice(1)

/** What the numbers are about, opening the sentence. `subject` is an area label, a movement phrase or a goal's wording. */
const opening = (measure: TrendMeasure, subject: string, voice: TrendVoice): string => {
  if (measure === 'movement') return subject
  if (measure === 'ease') return `“${subject}”`
  const area = lowerFirst(subject)
  if (measure === 'stiffness') return `Stiffness in ${voice === 'client' ? 'your' : 'the'} ${area}`
  return voice === 'client' ? `Your ${area}` : `${subject} pain`
}

/**
 * The comparison as one sentence: "Your lower back went from 7 to 2 out of 10, 5 points lower."
 * It says what was recorded and never why it changed.
 */
export function changeSentence(trend: ThenNow, subject: string, voice: TrendVoice): string {
  const start = opening(trend.measure, subject, voice)
  const unit = trend.measure === 'movement' ? '' : ' out of 10'
  const [then, now] = [shown(trend.first), shown(trend.latest)]
  if (trend.count === 1) return `${start} was recorded once, at ${now}${unit}.`
  if (trend.direction === 'same') {
    return `${start} is about the same: ${then === now ? `${now}${unit} then and now` : `${then} then and ${now} now${unit}`}.`
  }
  return `${start} went from ${then} to ${now}${unit}, ${changeAmount(trend)}.`
}
