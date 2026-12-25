import type { AreaStory } from '@/data/demo/selectors'
import { GAP_DAYS, changePhrase } from '@/domain/care'
import { daysBetween, fmtDate } from '@/lib/formatting/time'

const longDate = (at: number | string) => fmtDate(at).replace(/ \d{4}$/, '').replace(' ', '\u00a0')

/** "down from 7 to 2", "about the same at 5" or "4 out of 10": finishes the sentence the area begins. */
export function storyChange({ trend }: AreaStory): string {
  const [then, now] = [trend.first.value, trend.latest.value]
  if (trend.count === 1) return `${now} out of 10`
  // It may only break before the two numbers, never between them.
  if (trend.direction !== 'same') return changePhrase(trend).toLocaleLowerCase().replace(' from ', '\u00a0from ').replace(' to ', '\u00a0to\u00a0')
  return then === now ? `about the same at\u00a0${now}` : `about the same, ${then} then and ${now}\u00a0now`
}

export function storySince({ trend }: AreaStory, now: number): string {
  const quiet = daysBetween(trend.latest.at, now)
  // The gap rule of the charts: past it, the last score is old news and the screen says so.
  if (quiet > GAP_DAYS) return `Last recorded on ${longDate(trend.latest.at)}`
  return trend.count === 1 ? 'Your first entry' : `Since ${longDate(trend.first.at)}`
}
