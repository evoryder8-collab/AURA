import { env } from '@/config/env'

/** Timestamps are stored in UTC and shown in the practice's time zone. */
export const PRACTICE_TIME_ZONE: string = env.practiceTimeZone

const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(options)
  let value = formatters.get(key)
  if (!value) {
    value = new Intl.DateTimeFormat('en-GB', { timeZone: PRACTICE_TIME_ZONE, ...options })
    formatters.set(key, value)
  }
  return value
}

const toDate = (value: string | number | Date) => (value instanceof Date ? value : new Date(value))

export const fmtTime = (value: string | number | Date) =>
  formatter({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(toDate(value))

export const fmtDay = (value: string | number | Date) =>
  formatter({ weekday: 'short', day: 'numeric', month: 'short' }).format(toDate(value)).replace(',', '')

/** "Tuesday 24 November" */
export const fmtLongDay = (value: string | number | Date) =>
  formatter({ weekday: 'long', day: 'numeric', month: 'long' }).format(toDate(value))

export const fmtDate = (value: string | number | Date) =>
  formatter({ day: 'numeric', month: 'long', year: 'numeric' }).format(toDate(value))

export const fmtShortDate = (value: string | number | Date) =>
  formatter({ day: 'numeric', month: 'short' }).format(toDate(value))

/** yyyy-mm-dd of the calendar day in the practice time zone. */
export function dayKey(value: string | number | Date) {
  const parts = formatter({ year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(toDate(value))
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '00'
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function daysBetween(from: string | number | Date, to: string | number | Date) {
  const a = Date.parse(`${dayKey(from)}T00:00:00Z`)
  const b = Date.parse(`${dayKey(to)}T00:00:00Z`)
  return Math.round((b - a) / 86_400_000)
}

/** "Today", "Yesterday", "Tomorrow" or "Sun 22 Nov". */
export function relativeDay(value: string | number | Date, now: string | number | Date = Date.now()) {
  const diff = daysBetween(now, value)
  if (diff === 0) return 'Today'
  if (diff === -1) return 'Yesterday'
  if (diff === 1) return 'Tomorrow'
  return fmtDay(value)
}

/** "Yesterday · 18:40" */
export const relativeWhen = (value: string | number | Date, now: string | number | Date = Date.now()) =>
  `${relativeDay(value, now)} · ${fmtTime(value)}`

/** Someone up at 04:00 is starting a day; at 01:00 they are still ending one. */
export function greeting(now: number | Date = Date.now()) {
  const hour = Number(formatter({ hour: '2-digit', hourCycle: 'h23' }).format(toDate(now)))
  if (hour < 3) return 'Good evening'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export const minutesLabel = (minutes: number) => `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`

/** A long stretch in the largest sensible unit: "95 minutes", "9 hours", "7 days". */
export function spanLabel(minutes: number) {
  if (minutes < 120) return minutesLabel(minutes)
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} hours`
  return `${Math.round(hours / 24)} days`
}

/** For use inside a sentence: "today", "yesterday", "tomorrow" or "on Sat 14 Nov". */
export function dayPhrase(value: string | number | Date, now: string | number | Date = Date.now()) {
  const day = relativeDay(value, now)
  return day === 'Today' || day === 'Yesterday' || day === 'Tomorrow' ? day.toLocaleLowerCase() : `on ${day}`
}

/** For use inside a sentence: "yesterday at 18:40" or "on Sat 14 Nov at 09:10". */
export const whenPhrase = (value: string | number | Date, now: string | number | Date = Date.now()) =>
  `${dayPhrase(value, now)} at ${fmtTime(value)}`

/** The same words, kept on one line: a date or a duration that breaks in the middle is read twice. */
export const unbroken = (text: string) => text.replace(/ /g, '\u00a0')

/** "in 50 minutes", "in 2 hours 10 minutes", "tomorrow": how long the therapist has. */
export function untilPhrase(value: string | number | Date, now: number = Date.now()) {
  const minutes = Math.round((toDate(value).getTime() - now) / 60_000)
  if (minutes <= 0) return 'now'
  if (minutes < 60) return unbroken(`in ${minutesLabel(minutes)}`)
  if (daysBetween(now, value) > 0) return dayPhrase(value, now)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return `in ${unbroken(`${hours} ${hours === 1 ? 'hour' : 'hours'}`)}${rest ? ` ${unbroken(minutesLabel(rest))}` : ''}`
}
