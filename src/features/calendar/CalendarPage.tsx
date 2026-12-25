import { Check, CheckCheck, ChevronLeft, ChevronRight, CirclePlay, Clock3, Plus, TimerOff, UserCheck, type LucideIcon } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/design-system/Button'
import { Modal } from '@/components/design-system/Modal'
import { PageHeader } from '@/components/design-system/PageHeader'
import { Spinner } from '@/components/design-system/Spinner'
import type { DemoAppointment } from '@/data/demo/model'
import { timerLeftRunning } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { appointmentsForTherapist, getDemoTherapist } from '@/data/demo/team'
import { useAuth } from '@/features/auth/auth-context'
import { addDays, CLOSING_MINUTES, formatDayKey, holdsTime, OPENING_MINUTES, serviceName, startOfWeek, weekdayOf, zonedParts } from '@/features/visits/slots'
import { fmtDay, fmtTime, minutesLabel, PRACTICE_TIME_ZONE, unbroken } from '@/lib/formatting/time'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useNow } from '@/lib/useNow'
import { NewAppointmentSheet } from './NewAppointmentSheet'
import './calendar.css'

const tz = PRACTICE_TIME_ZONE

type Cue = { label: string; icon: LucideIcon; tone: 'live' | 'done' | 'arrived' | 'pending' | 'confirmed' }

/** One small status cue per visit: an icon shape plus its word, never colour alone. */
function statusCue(appointment: DemoAppointment, now: number): Cue {
  if (timerLeftRunning(appointment, now)) return { label: 'Timer left running', icon: TimerOff, tone: 'pending' }
  if (appointment.session?.startedAt && !appointment.session.finishedAt) return { label: 'In session', icon: CirclePlay, tone: 'live' }
  if (appointment.status === 'completed' || appointment.session?.finishedAt) return { label: 'Finished', icon: CheckCheck, tone: 'done' }
  if (appointment.arrival) return { label: 'Checked in', icon: UserCheck, tone: 'arrived' }
  if (appointment.status === 'requested' || appointment.status === 'pending') return { label: 'Awaiting reply', icon: Clock3, tone: 'pending' }
  return { label: 'Confirmed', icon: Check, tone: 'confirmed' }
}

const endOf = (appointment: DemoAppointment) => new Date(appointment.startsAt).getTime() + appointment.durationMinutes * 60_000
const timeRange = (appointment: DemoAppointment) => `${fmtTime(appointment.startsAt)}–${fmtTime(endOf(appointment))}`
/** "Clara M." where a column is too narrow for a surname in one piece. */
const shortName = (name: string) => name.replace(/\s+(\S)\S*$/, '\u00a0$1.')
const visitCount = (count: number) => `${count} ${count === 1 ? 'visit' : 'visits'}`

/** Opening hours, stretched only by a visit booked outside them: looking at night never adds empty hours to the day. */
function dayHours(visits: readonly DemoAppointment[]) {
  const starts = visits.map((item) => zonedParts(item.startsAt, tz).minutes)
  const ends = visits.map((item, index) => (starts[index] ?? 0) + item.durationMinutes)
  return {
    first: Math.floor(Math.min(OPENING_MINUTES, ...starts) / 60),
    last: Math.min(24, Math.ceil(Math.max(CLOSING_MINUTES, ...ends) / 60)),
  }
}

/** Where a visit stands in its day, in hours from the first one shown. */
const placeOf = (appointment: DemoAppointment, first: number) =>
  ({ '--from': zonedParts(appointment.startsAt, tz).minutes / 60 - first, '--span': appointment.durationMinutes / 60 }) as CSSProperties

export function CalendarPage() {
  const { demoTherapistId } = useAuth()
  const hydrated = useDemoStore((state) => state.hydrated)
  const therapists = useDemoStore((state) => state.therapists)
  const clients = useDemoStore((state) => state.clients)
  const appointments = useDemoStore((state) => state.appointments)
  const wide = useMediaQuery('(min-width: 760px)')
  const now = useNow()
  const [weekStart, setWeekStart] = useState(() => startOfWeek(zonedParts(Date.now(), tz).dayKey))
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [message, setMessage] = useState('')

  if (!hydrated) return <Spinner label="Opening your calendar" fullPage />
  const therapist = getDemoTherapist({ therapists }, demoTherapistId)
  if (!therapist) {
    return (
      <div className="page">
        <p className="empty">This account has no therapist profile in the demo.</p>
      </div>
    )
  }

  const today = zonedParts(now, tz).dayKey
  const thisWeek = startOfWeek(today)
  const days = Array.from({ length: 7 }, (_, offset) => addDays(weekStart, offset))
  const byDay = new Map<string, DemoAppointment[]>(days.map((key) => [key, []]))
  for (const appointment of appointmentsForTherapist({ appointments }, therapist.id).filter(holdsTime)) {
    byDay.get(zonedParts(appointment.startsAt, tz).dayKey)?.push(appointment)
  }
  for (const list of byDay.values()) list.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const clientOf = (appointment: DemoAppointment) => clients.find((client) => client.id === appointment.clientId)
  const open = openId ? appointmentsForTherapist({ appointments }, therapist.id).find((item) => item.id === openId) : undefined
  const weekLabel = `${formatDayKey(weekStart, { day: 'numeric', month: 'short' })} – ${formatDayKey(addDays(weekStart, 6), { day: 'numeric', month: 'short' })}`

  const visits = [...byDay.values()].flat()
  const hoursBooked = Math.round(visits.reduce((sum, item) => sum + item.durationMinutes, 0) / 60)

  const view = { days, byDay, today, now, clientOf, onOpen: setOpenId, workingDays: therapist.workingDays }

  return (
    <div className="page calendar">
      <PageHeader
        title="Calendar"
        actions={
          <Button icon={<Plus size={18} aria-hidden="true" />} onClick={() => setCreating(true)}>
            New appointment
          </Button>
        }
      />

      <div className="calendar__nav">
        <Button
          variant="secondary"
          className="calendar__step"
          aria-label="Previous week"
          onClick={() => setWeekStart(addDays(weekStart, -7))}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </Button>
        <h2 className="calendar__week" aria-live="polite">
          <span className="visually-hidden">Week of </span>
          {weekLabel}
        </h2>
        <Button variant="secondary" className="calendar__step" aria-label="Next week" onClick={() => setWeekStart(addDays(weekStart, 7))}>
          <ChevronRight size={20} aria-hidden="true" />
        </Button>
        {weekStart === thisWeek ? null : (
          <Button variant="ghost" size="sm" onClick={() => setWeekStart(thisWeek)}>
            This week
          </Button>
        )}
        <p className="calendar__load">
          {visits.length ? (
            <>
              <strong>{visitCount(visits.length)}</strong>, about {hoursBooked} {hoursBooked === 1 ? 'hour' : 'hours'} at the table
            </>
          ) : (
            'Nothing booked this week'
          )}
        </p>
      </div>

      <p className="calendar__status" role="status">
        {message}
      </p>

      {wide ? <WeekGrid {...view} /> : <Agenda key={weekStart} {...view} />}

      {open ? (
        <AppointmentSheet appointment={open} clientName={clientOf(open)?.displayName ?? 'Client'} today={today} onClose={() => setOpenId(null)} />
      ) : null}

      {creating ? (
        <NewAppointmentSheet
          therapist={therapist}
          onClose={() => setCreating(false)}
          onBooked={({ startsAt, client }) => {
            setCreating(false)
            setWeekStart(startOfWeek(zonedParts(startsAt, tz).dayKey))
            setMessage(`Booked ${client.displayName} on ${fmtDay(startsAt)} at ${fmtTime(startsAt)}.`)
          }}
        />
      ) : null}
    </div>
  )
}

type ViewProps = {
  days: string[]
  byDay: Map<string, DemoAppointment[]>
  today: string
  now: number
  clientOf: (appointment: DemoAppointment) => { displayName: string } | undefined
  onOpen: (id: string) => void
  workingDays: readonly number[]
}

function WeekGrid({ days, byDay, today, now, clientOf, onOpen, workingDays }: ViewProps) {
  const { first, last } = dayHours(days.flatMap((key) => byDay.get(key) ?? []))
  const hours = Array.from({ length: last - first }, (_, index) => first + index)
  const nowHours = zonedParts(now, tz).minutes / 60 - first

  // A free day off gives some of its width to the days with names in them.
  const widths = days.map((key) => (workingDays.includes(weekdayOf(key)) || byDay.get(key)?.length ? '1fr' : '0.66fr'))

  return (
    <div className="week" style={{ '--hours': hours.length, gridTemplateColumns: `58px ${widths.map((width) => `minmax(0, ${width})`).join(' ')}` } as CSSProperties}>
      <div className="week__gutter" aria-hidden="true">
        <div className="week__corner" />
        <div className="week__hours">
          {hours.map((hour, index) => (
            <span key={hour} style={{ '--from': index } as CSSProperties}>
              {String(hour).padStart(2, '0')}:00
            </span>
          ))}
        </div>
      </div>
      {days.map((key) => {
        const list = byDay.get(key) ?? []
        const isToday = key === today
        const working = workingDays.includes(weekdayOf(key))
        const headingId = `day-${key}`
        return (
          <div key={key} className={`week__col${isToday ? ' is-today' : ''}`} role="group" aria-labelledby={headingId}>
            <div className="week__dayhead">
              <h3 id={headingId}>
                <span className="week__weekday">{formatDayKey(key, { weekday: 'short' })}</span>{' '}
                <span className="week__date num">{formatDayKey(key, { day: 'numeric' })}</span>{' '}
                <span className="visually-hidden">{formatDayKey(key, { month: 'long' })} </span>
                {isToday ? <span className="week__today">Today</span> : null}
              </h3>
              <p>{list.length ? visitCount(list.length) : working ? 'No visits' : 'Day off'}</p>
            </div>
            <div className={`week__lane${working ? '' : ' is-off'}`}>
              {list.length ? (
                <ul className="week__visits">
                  {list.map((appointment) => {
                    const cue = statusCue(appointment, now)
                    const Icon = cue.icon
                    const name = clientOf(appointment)?.displayName ?? 'Client'
                    return (
                      <li key={appointment.id} style={placeOf(appointment, first)}>
                        <button
                          type="button"
                          className={`cal-block cal-block--${cue.tone}${endOf(appointment) < now ? ' is-past' : ''}`}
                          data-room={appointment.durationMinutes >= 75 ? 'tall' : appointment.durationMinutes >= 60 ? 'hour' : undefined}
                          onClick={() => onOpen(appointment.id)}
                        >
                          <span className="cal-block__name">{name}</span>
                          <span className="cal-block__name cal-block__name--short" aria-hidden="true">
                            {shortName(name)}
                          </span>{' '}
                          <span className="cal-block__time num">
                            {cue.tone === 'confirmed' ? null : <Icon size={14} aria-hidden="true" />}
                            {fmtTime(appointment.startsAt)}
                            <span className="cal-block__until">–{fmtTime(endOf(appointment))}</span>
                          </span>{' '}
                          <span className="cal-block__service">{serviceName(appointment.sessionType)}</span>
                          <span className="visually-hidden">, {cue.label}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : null}
              {isToday && nowHours >= 0 && nowHours <= hours.length ? (
                <span className="week__now" style={{ '--from': nowHours } as CSSProperties} aria-hidden="true" />
              ) : null}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** A phone's calendar: the whole week as one small picture, then its days as a list. */
function Agenda(view: ViewProps) {
  const { days, byDay, today } = view
  const { first, last } = dayHours(days.flatMap((key) => byDay.get(key) ?? []))
  // Days already behind the therapist fold away, so the list starts with today.
  const gone = days.includes(today) ? days.filter((key) => key < today) : []
  const goneVisits = gone.reduce((sum, key) => sum + (byDay.get(key)?.length ?? 0), 0)

  const goTo = (key: string) => {
    const heading = document.getElementById(`agenda-${key}`)
    const folded = heading?.closest('details')
    if (folded) folded.open = true
    heading?.scrollIntoView({ block: 'start' })
    heading?.focus({ preventScroll: true })
  }

  return (
    <div className="calendar__phone">
      <div className="strip card" role="group" aria-label="The week at a glance">
        {days.map((key) => {
          const list = byDay.get(key) ?? []
          const working = view.workingDays.includes(weekdayOf(key))
          return (
            <button
              key={key}
              type="button"
              className={`strip__day${key === today ? ' is-today' : ''}`}
              aria-label={`${formatDayKey(key, { weekday: 'long', day: 'numeric', month: 'long' })}, ${list.length ? visitCount(list.length) : working ? 'no visits' : 'day off'}. Go to this day`}
              onClick={() => goTo(key)}
            >
              <span>{formatDayKey(key, { weekday: 'short' })}</span>
              <strong className="num">{formatDayKey(key, { day: 'numeric' })}</strong>
              <span className={`strip__lane${working ? '' : ' is-off'}`} style={{ '--hours': last - first } as CSSProperties}>
                {list.map((appointment) => (
                  <i
                    key={appointment.id}
                    className={`cal-block--${statusCue(appointment, view.now).tone}${endOf(appointment) < view.now ? ' is-past' : ''}`}
                    style={placeOf(appointment, first)}
                  />
                ))}
              </span>
              <span className="strip__count num">{list.length || (working ? '0' : 'Off')}</span>
            </button>
          )
        })}
      </div>
      {gone.length ? (
        <details className="agenda__gone">
          <summary>Earlier this week, {visitCount(goneVisits)}</summary>
          <AgendaDays {...view} days={gone} />
        </details>
      ) : null}
      <AgendaDays {...view} days={days.filter((key) => !gone.includes(key))} />
    </div>
  )
}

function AgendaDays({ days, byDay, today, now, clientOf, onOpen, workingDays }: ViewProps) {
  return (
    <ol className="agenda">
      {days.map((key) => {
        const list = byDay.get(key) ?? []
        return (
          <li key={key} className="agenda__day">
            <h3 id={`agenda-${key}`} tabIndex={-1} className="agenda__date">
              {key === today ? 'Today, ' : ''}
              {formatDayKey(key)}
              {list.length ? null : <span>{workingDays.includes(weekdayOf(key)) ? 'Nothing booked' : 'Day off'}</span>}
            </h3>
            {list.length ? (
              <ul className="agenda__list card">
                {list.map((appointment) => {
                  const cue = statusCue(appointment, now)
                  const Icon = cue.icon
                  return (
                    <li key={appointment.id}>
                      <button
                        type="button"
                        className={`agenda-item agenda-item--${cue.tone}${endOf(appointment) < now ? ' is-past' : ''}`}
                        onClick={() => onOpen(appointment.id)}
                      >
                        <span className="agenda-item__time num">{fmtTime(appointment.startsAt)}</span>{' '}
                        <span className="agenda-item__body">
                          <strong>{clientOf(appointment)?.displayName ?? 'Client'}</strong>{' '}
                          <span>
                            {serviceName(appointment.sessionType)}, {unbroken(minutesLabel(appointment.durationMinutes))}
                          </span>{' '}
                          {/* Confirmed is what every visit is; only the others need a line of their own. */}
                          <span className={cue.tone === 'confirmed' ? 'visually-hidden' : 'agenda-item__cue'}>
                            {cue.tone === 'confirmed' ? null : <Icon size={16} aria-hidden="true" />}
                            {cue.label}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}

function AppointmentSheet({
  appointment,
  clientName,
  today,
  onClose,
}: {
  appointment: DemoAppointment
  clientName: string
  today: string
  onClose: () => void
}) {
  const now = useNow()
  const cue = statusCue(appointment, now)
  const Icon = cue.icon
  const finished = appointment.status === 'completed' || Boolean(appointment.session?.finishedAt)
  const started = Boolean(appointment.session?.startedAt)
  const dayOf = !finished && (started || zonedParts(appointment.startsAt, tz).dayKey === today)
  const arrivalFirst = dayOf && !appointment.arrival && !started

  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={clientName}
      description={`${fmtDay(appointment.startsAt)}, ${timeRange(appointment)}`}
    >
      <div className="cal-sheet">
        <dl className="cal-sheet__facts">
          <div>
            <dt>Visit</dt>
            <dd>
              {serviceName(appointment.sessionType)}, {unbroken(minutesLabel(appointment.durationMinutes))}
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd className="cal-sheet__cue">
              <Icon size={16} aria-hidden="true" /> {cue.label}
            </dd>
          </div>
          <div>
            <dt>Room</dt>
            <dd>{appointment.room}</dd>
          </div>
        </dl>
        <div className="cal-sheet__actions">
          {arrivalFirst ? (
            <Link to={`/therapist/arrival/${appointment.id}`} className="button button--primary button--lg">
              Begin arrival
            </Link>
          ) : null}
          {timerLeftRunning(appointment, now)?.stopped ? (
            <Link to={`/therapist/session/${appointment.id}/finish`} className="button button--primary button--lg">
              Set when the session ended
            </Link>
          ) : null}
          {dayOf ? (
            <Link
              to={`/therapist/session/${appointment.id}`}
              className={`button button--lg ${arrivalFirst ? 'button--secondary' : 'button--primary'}`}
            >
              Open Session Mode
            </Link>
          ) : null}
          <Link to={`/therapist/clients/${appointment.clientId}`} className="button button--secondary button--lg">
            Open {clientName}
          </Link>
        </div>
      </div>
    </Modal>
  )
}
