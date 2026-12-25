import { Link, useNavigate } from 'react-router-dom'
import { DayRibbon, type DayBooking } from '@/components/charts'
import type { DemoAppointment, DemoState } from '@/data/demo/model'
import { clientSummary, getClient, timerLeftRunning } from '@/data/demo/selectors'
import { holdsTime } from '@/features/visits/slots'
import { dayKey, fmtTime, relativeDay, unbroken } from '@/lib/formatting/time'

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })
const endOf = (item: DemoAppointment) => Date.parse(item.startsAt) + item.durationMinutes * 60_000

function stateOf(item: DemoAppointment, nextId: string | undefined, now: number): DayBooking['state'] {
  if (item.status === 'completed' || item.session?.finishedAt || timerLeftRunning(item, now)) return 'done'
  if (item.session) return 'now'
  if (item.id === nextId) return 'next'
  return endOf(item) <= now ? 'past' : 'later'
}

/** The working day in one picture; on a day off, the next day that has visits. */
export function TheDay({ appointments, nextId, state, now }: { appointments: readonly DemoAppointment[]; nextId: string | undefined; state: DemoState; now: number }) {
  const navigate = useNavigate()
  const days = new Map<string, DemoAppointment[]>()
  for (const item of appointments) {
    const key = dayKey(item.startsAt)
    if (holdsTime(item) && key >= dayKey(now)) days.set(key, [...(days.get(key) ?? []), item])
  }
  const today = days.get(dayKey(now)) ?? []
  const [following, after] = [...days].filter(([key]) => key > dayKey(now)).map(([, items]) => items)
  const shown = today.length ? today : (following ?? [])
  const later = today.length ? following : after
  const first = shown[0]
  if (!first) return null

  const bookings: DayBooking[] = shown.map((item) => {
    const summary = clientSummary(state, item.clientId, now)
    return {
      id: item.id,
      start: Date.parse(item.startsAt),
      minutes: item.durationMinutes,
      name: summary?.client.displayName ?? 'Client',
      state: stateOf(item, nextId, now),
      detail: summary?.areaLabel ?? (summary?.visitCount === 0 ? 'First visit' : undefined),
      pain: summary?.trend?.latest.value,
    }
  })
  const day = relativeDay(first.startsAt, now)
  const count = `${shown.length} ${shown.length === 1 ? 'visit' : 'visits'}`
  const until = Math.max(...shown.map(endOf))
  const finished = bookings.every((item) => item.state === 'done')
  const todays = finished ? `All done for today, ${count}` : until > now ? `${count} today, until ${fmtTime(until)}` : `${count} today, the last until ${fmtTime(until)}`
  return (
    <section className="card the-day" aria-labelledby="day-title">
      <div className="today__head">
        <h2 id="day-title" className="title-md">
          {today.length ? todays : `Nothing booked today, ${count} ${day === 'Tomorrow' ? 'tomorrow' : `on ${day}`}`}
        </h2>
        <Link to="/therapist/calendar" className="today__link">
          Calendar
        </Link>
      </div>
      <DayRibbon label={day} bookings={bookings} now={now} onSelect={(id) => navigate(`/therapist/clients/${shown.find((item) => item.id === id)?.clientId}`)} />
      {later?.[0] ? (
        <p className="the-day__later">
          <strong>{relativeDay(later[0].startsAt, now)}</strong>{' '}
          {list.format(later.map((item) => unbroken(`${getClient(state, item.clientId)?.preferredName ?? 'a client'} at ${fmtTime(item.startsAt)}`)))}
        </p>
      ) : null}
    </section>
  )
}
