import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/design-system/Button'
import { Spinner } from '@/components/design-system/Spinner'
import { Portrait } from '@/components/ui/Portrait'
import type { DemoAppointment, DemoTherapist } from '@/data/demo/model'
import { useDemoStore } from '@/data/demo/store'
import { useAuth } from '@/features/auth/auth-context'
import { minutesLabel, PRACTICE_TIME_ZONE, whenPhrase } from '@/lib/formatting/time'
import { NextVisitCard } from './NextVisitCard'
import { availableStarts, bookingDays, SERVICES, startProblem, zonedParts, type Service, type StartProblem } from './slots'
import { SlotPicker, type SlotDay } from './SlotPicker'
import { TherapistFace } from './TherapistFace'
import './book.css'

type Step = 'therapist' | 'service' | 'time' | 'confirm' | 'done'
const STEPS: readonly Step[] = ['therapist', 'service', 'time', 'confirm']
const ROOM = 'Garden room'

/** The visits a new booking must not overlap: the therapist's and the client's own. */
const busyFor = (therapistId: string, clientId: string, appointments: readonly DemoAppointment[]) =>
  appointments.filter((appointment) => appointment.therapistId === therapistId || appointment.clientId === clientId)

/** Free days and times for one therapist and length, leaving out anything that clashes with the client's own visits too. */
function slotDays(input: {
  therapist: DemoTherapist
  clientId: string
  minutes: number
  appointments: readonly DemoAppointment[]
  now: number
}): SlotDay[] {
  const busy = busyFor(input.therapist.id, input.clientId, input.appointments)
  return bookingDays({ now: input.now, workingDays: input.therapist.workingDays, timeZone: PRACTICE_TIME_ZONE }).map((key) => ({
    key,
    starts: availableStarts({
      dayKey: key,
      durationMinutes: input.minutes,
      busy,
      now: input.now,
      timeZone: PRACTICE_TIME_ZONE,
      workingDays: input.therapist.workingDays,
    }),
  }))
}

export function BookVisitPage() {
  const { demoClientId } = useAuth()
  const hydrated = useDemoStore((state) => state.hydrated)
  const therapists = useDemoStore((state) => state.therapists)
  const appointments = useDemoStore((state) => state.appointments)
  const addAppointment = useDemoStore((state) => state.addAppointment)
  const [now] = useState(Date.now)
  const [step, setStep] = useState<Step>('therapist')
  const [therapistId, setTherapistId] = useState<string | null>(null)
  const [minutes, setMinutes] = useState<Service['minutes'] | null>(null)
  const [dayKey, setDayKey] = useState<string | null>(null)
  const [startsAt, setStartsAt] = useState<string | null>(null)
  const [error, setError] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const shownStep = useRef(step)

  // Each step change moves focus to the new step's heading so screen readers announce where they are.
  useEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    heading.current?.focus()
  }, [step])

  if (!hydrated) return <Spinner label="Opening booking" fullPage />
  if (!demoClientId) {
    return (
      <div className="page">
        <p className="empty">This account has no client profile in the demo.</p>
      </div>
    )
  }
  const clientId = demoClientId

  const therapist = therapists.find((item) => item.id === therapistId)
  const service = SERVICES.find((item) => item.minutes === minutes)
  const days = therapist && service ? slotDays({ therapist, clientId, minutes: service.minutes, appointments, now }) : []
  const activeDay = days.find((day) => day.key === dayKey && day.starts.length) ?? days.find((day) => day.starts.length)

  const go = (next: Step) => {
    setError('')
    setStep(next)
  }
  const back = () => go(STEPS[Math.max(0, STEPS.indexOf(step) - 1)] ?? 'therapist')

  const visit =
    therapist && service && startsAt
      ? ({
          clientId,
          therapistId: therapist.id,
          startsAt,
          durationMinutes: service.minutes,
          sessionType: service.name,
          status: 'confirmed',
          intakeStatus: 'complete',
          room: ROOM,
        } as const)
      : null

  const book = () => {
    if (!therapist || !visit) return
    // The chosen time is checked again: it may have passed, or another booking taken it, since it was shown.
    const local = zonedParts(visit.startsAt, PRACTICE_TIME_ZONE)
    const problem = startProblem({
      dayKey: local.dayKey,
      minutes: local.minutes,
      durationMinutes: visit.durationMinutes,
      busy: busyFor(therapist.id, clientId, useDemoStore.getState().appointments),
      now: Date.now(),
      timeZone: PRACTICE_TIME_ZONE,
      workingDays: therapist.workingDays,
    })
    if (problem) {
      const reason: Record<StartProblem, string> = {
        past: 'That time has just passed. Please choose a later one.',
        taken: 'That time has just been taken. Please choose another.',
        closed: `${therapist.preferredName} no longer works on that day. Please choose another.`,
        outside_hours: 'That time is outside opening hours. Please choose another.',
      }
      setStartsAt(null)
      setStep('time')
      setError(reason[problem])
      return
    }
    addAppointment(visit)
    go('done')
  }

  if (step === 'done' && therapist && visit) {
    return (
      <div className="page book">
        <section className="card book-done" aria-labelledby="book-step-title">
          <Portrait name={therapist.displayName} portrait={therapist.portrait} size="xl" glow />
          <h1 id="book-step-title" ref={heading} tabIndex={-1} className="book__title">
            You’re booked with {therapist.preferredName} {whenPhrase(visit.startsAt, now)}
          </h1>
          <p>
            {minutesLabel(visit.durationMinutes)} in the {ROOM.toLowerCase()}. On the day, you can check in from Visits.
          </p>
          <div className="book-done__actions">
            <Link to="/client/visits" className="button button--primary button--lg">
              See my visits
            </Link>
            <Link to="/client/home" className="button button--secondary button--lg">
              Back to home
            </Link>
          </div>
        </section>
      </div>
    )
  }

  const index = STEPS.indexOf(step)
  return (
    <div className="page book">
      <div className="book__top">
        {step === 'therapist' ? (
          <Link to="/client/visits" className="back-link">
            <ChevronLeft size={18} aria-hidden="true" /> Visits
          </Link>
        ) : (
          <button type="button" className="back-link" onClick={back}>
            <ChevronLeft size={18} aria-hidden="true" /> Back
          </button>
        )}
        <div className="book__progress">
          <span>
            Step {index + 1} of {STEPS.length}
          </span>
          <span className="book__bars" aria-hidden="true">
            {STEPS.map((item, position) => (
              <span key={item} className={position <= index ? 'is-done' : undefined} />
            ))}
          </span>
        </div>
      </div>

      <h1 className="visually-hidden">Book a visit</h1>

      {step === 'therapist' ? (
        <StepSection title="Who would you like to see?" heading={heading}>
          <div className="book__people">
            {therapists.map((item) => {
              const seen = appointments.filter(
                (appointment) =>
                  appointment.clientId === clientId && appointment.therapistId === item.id && appointment.status === 'completed',
              ).length
              const away = item.availability.status === 'away'
              const first = away
                ? undefined
                : slotDays({ therapist: item, clientId, minutes: 60, appointments, now }).find((day) => day.starts.length)
                    ?.starts[0]
              return (
                <button
                  key={item.id}
                  type="button"
                  className="card book-person"
                  aria-pressed={item.id === therapistId}
                  disabled={away || !first}
                  onClick={() => {
                    setTherapistId(item.id)
                    setDayKey(null)
                    setStartsAt(null)
                    go('service')
                  }}
                >
                  <span className="book-person__copy">
                    <strong>{item.displayName}</strong>{' '}
                    <span>{seen ? `${seen} ${seen === 1 ? 'visit' : 'visits'} with you` : 'New to you'}</span>{' '}
                    <span className="book-person__more">{item.specialties.join('\n')}</span>{' '}
                    <b>
                      {first ? (
                        <>
                          Next opening <span className="nowrap">{whenPhrase(first, now)}</span>
                        </>
                      ) : away ? (
                        item.availability.label
                      ) : (
                        'No openings in the next two weeks'
                      )}
                    </b>
                  </span>
                  <TherapistFace therapist={item} />
                </button>
              )
            })}
          </div>
        </StepSection>
      ) : null}

      {step === 'service' && therapist ? (
        <StepSection title="How long would you like?" heading={heading} therapist={therapist} chosen={`With ${therapist.preferredName}`}>
          <div className="book__lengths">
            {SERVICES.map((item) => (
              <button
                key={item.minutes}
                type="button"
                className="card book-length"
                aria-pressed={item.minutes === minutes}
                onClick={() => {
                  setMinutes(item.minutes)
                  setStartsAt(null)
                  go('time')
                }}
              >
                <span className="book-length__minutes">
                  <strong className="num">{item.minutes}</strong> minutes
                </span>{' '}
                <span className="book-length__copy">
                  <strong>{item.name}</strong> <span>{item.detail}</span>
                </span>
                <ChevronRight size={22} aria-hidden="true" />
              </button>
            ))}
          </div>
        </StepSection>
      ) : null}

      {step === 'time' && therapist && service ? (
        <StepSection
          title="Pick a day and time"
          heading={heading}
          therapist={therapist}
          chosen={`${minutesLabel(service.minutes)} with ${therapist.preferredName}`}
        >
          {error ? (
            <p className="book__error" role="alert">
              {error}
            </p>
          ) : null}
          {activeDay ? (
            <SlotPicker
              days={days}
              dayKey={activeDay.key}
              onDay={(key) => {
                setDayKey(key)
                setStartsAt(null)
              }}
              startsAt={startsAt}
              onStart={(start) => {
                setStartsAt(start)
                go('confirm')
              }}
            />
          ) : (
            <p className="empty">
              {therapist.preferredName} has no {service.minutes}-minute openings in the next two weeks. Try a shorter visit or
              another therapist.
            </p>
          )}
        </StepSection>
      ) : null}

      {step === 'confirm' && therapist && visit ? (
        <StepSection title="Check and book" heading={heading}>
          <div className="book__check">
            <NextVisitCard visit={visit} therapist={therapist} now={now} checkIn={false} full label="Your visit" />
            <Button size="lg" fullWidth onClick={book}>
              Book this visit
            </Button>
          </div>
        </StepSection>
      ) : null}
    </div>
  )
}

/** One question. Once a therapist is chosen, their face and what is chosen so far stand beside it. */
function StepSection({
  title,
  heading,
  therapist,
  chosen,
  children,
}: {
  title: string
  heading: RefObject<HTMLHeadingElement | null>
  therapist?: DemoTherapist
  chosen?: string
  children: ReactNode
}) {
  return (
    <section className="book__step" aria-labelledby="book-step-title">
      <div className="book__intro">
        <h2 id="book-step-title" ref={heading} tabIndex={-1} className="book__title">
          {title}
        </h2>
        {therapist ? (
          <>
            <p className="book__chosen">
              <Portrait name={therapist.displayName} portrait={therapist.portrait} size="xs" />
              {chosen}
            </p>
            <div className="book__face">
              <TherapistFace therapist={therapist} />
            </div>
          </>
        ) : null}
      </div>
      {children}
    </section>
  )
}
