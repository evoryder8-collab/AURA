import type { DemoState } from '@/data/demo/model'
import { SUMMARY_DAYS, clientObservations, mainArea } from '@/data/demo/selectors'
import { GAP_DAYS, areaKey, areaKeyLabel, areaSeries, changePhrase, getRegion, painTrend, parseAreaKey, type AreaKey, type ThenNow } from '@/domain/care'
import { practiceDayStart } from '@/lib/dates/practice'
import { daysBetween, fmtDate } from '@/lib/formatting/time'

/** What the client's own screens open with: one area, how it went, and the scores behind it. */
export type HomeStory = {
  /** Both sides when they were scored alike from first to last. */
  readonly areas: readonly AreaKey[]
  readonly label: string
  readonly trend: ThenNow
  readonly series: ReadonlyArray<{ readonly at: number; readonly value: number }>
}

/** The same area and period the therapist's summary leads with. It is the client's own record, so sharing plays no part. */
export function homeStory(state: DemoState, clientId: string, now: number): HomeStory | null {
  const area = mainArea(state, clientId, now)
  const parsed = area && parseAreaKey(area)
  if (!area || !parsed) return null
  const observations = clientObservations(state, clientId)
  const confirmations = state.confirmations.filter((item) => item.clientId === clientId)
  const range = { from: new Date(practiceDayStart(now, -SUMMARY_DAYS)).toISOString(), to: new Date(now).toISOString() }
  const seriesOf = (key: AreaKey) => areaSeries(observations, confirmations, key, range).map((point) => ({ at: Date.parse(point.observedAt), value: point.pain }))
  const series = seriesOf(area)
  const trend = painTrend(areaSeries(observations, confirmations, area, range))
  if (!trend) return null
  const twin = parsed.side === 'centre' ? null : areaKey(parsed.region, parsed.side === 'left' ? 'right' : 'left')
  const both = twin && JSON.stringify(seriesOf(twin)) === JSON.stringify(series)
  return { areas: both ? [area, twin] : [area], label: both ? getRegion(parsed.region).plural : areaKeyLabel(area), trend, series }
}

const longDate = (at: number | string) => fmtDate(at).replace(/ \d{4}$/, '').replace(' ', '\u00a0')

/** "down from 7 to 2", "about the same at 5" or "4 out of 10": finishes the sentence the area begins. */
export function storyChange({ trend }: HomeStory): string {
  const [then, now] = [trend.first.value, trend.latest.value]
  if (trend.count === 1) return `${now} out of 10`
  // It may only break before the two numbers, never between them.
  if (trend.direction !== 'same') return changePhrase(trend).toLocaleLowerCase().replace(' from ', '\u00a0from ').replace(' to ', '\u00a0to\u00a0')
  return then === now ? `about the same at\u00a0${now}` : `about the same, ${then} then and ${now}\u00a0now`
}

export function storySince({ trend }: HomeStory, now: number): string {
  const quiet = daysBetween(trend.latest.at, now)
  // The gap rule of the charts: past it, the last score is old news and the screen says so.
  if (quiet > GAP_DAYS) return `Last recorded on ${longDate(trend.latest.at)}`
  return trend.count === 1 ? 'Your first entry' : `Since ${longDate(trend.first.at)}`
}
