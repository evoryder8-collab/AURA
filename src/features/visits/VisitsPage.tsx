import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/design-system/Button'
import { Card } from '@/components/design-system/Card'
import { Modal } from '@/components/design-system/Modal'
import { PageHeader } from '@/components/design-system/PageHeader'
import { Spinner } from '@/components/design-system/Spinner'
import { Portrait } from '@/components/ui/Portrait'
import type { DemoAppointment } from '@/data/demo/model'
import { clientAppointments, clientBonus, followUpOpen, getTherapist, isAhead } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { useAuth } from '@/features/auth/auth-context'
import { daysBetween, fmtDay, fmtTime, minutesLabel, relativeDay, whenPhrase } from '@/lib/formatting/time'
import { useNow } from '@/lib/useNow'
import { NextVisitCard } from './NextVisitCard'
import { PastVisits } from './PastVisits'
import { holdsTime } from './slots'
import './visits.css'

const visitWhen = (visit: DemoAppointment, now: number) => `${relativeDay(visit.startsAt, now)} at ${fmtTime(visit.startsAt)}`

/** What is next, what else is booked, and what was. */
export function VisitsPage() {
  const { demoClientId } = useAuth()
  const state = useDemoStore()
  const now = useNow()
  const [cancelling, setCancelling] = useState<DemoAppointment | null>(null)
  const [message, setMessage] = useState('')

  if (!state.hydrated) return <Spinner label="Opening your visits" fullPage />
  if (!demoClientId) {
    return (
      <div className="page">
        <p className="empty">This account has no client profile in the demo.</p>
      </div>
    )
  }

  const therapistOf = (visit: DemoAppointment) => getTherapist(state, visit.therapistId)
  const mine = clientAppointments(state, demoClientId)
  const [next, ...later] = mine.filter((visit) => isAhead(visit, now))
  const credits = new Map(clientBonus(state, demoClientId).credits.map((credit) => [credit.appointmentId, credit.minutes]))
  // Every visit that held time and is no longer ahead, recorded or not, so a missed or unfinished one never vanishes.
  const past = mine
    .filter((visit) => holdsTime(visit) && !isAhead(visit, now))
    .reverse()
    .map((visit) => ({
      visit,
      therapist: therapistOf(visit),
      extra: credits.get(visit.id) ?? 0,
      response: state.followUps.find((item) => item.appointmentId === visit.id)?.response,
      open: followUpOpen(state, visit, now),
    }))
  const checkIn = Boolean(next && !next.arrival && daysBetween(now, next.startsAt) === 0)

  const confirmCancel = () => {
    if (!cancelling) return
    state.cancelAppointment(cancelling.id)
    setMessage(`Your visit ${whenPhrase(cancelling.startsAt, now)} is cancelled.`)
    setCancelling(null)
  }

  const book = (primary: boolean) => (
    <Link to="/client/visits/book" className={`button button--md button--${primary ? 'primary' : 'secondary'}`}>
      <CalendarPlus size={18} aria-hidden="true" />
      Book a visit
    </Link>
  )

  return (
    <div className="page visits">
      <PageHeader title="Visits" actions={next ? book(!checkIn) : null} />

      <p className="visits__status" role="status">
        {message}
      </p>

      <div className="visits__grid">
        <div className="visits__ahead">
          {next ? (
            <NextVisitCard visit={next} therapist={therapistOf(next)} now={now} checkIn={checkIn} full>
              <Button variant="ghost" onClick={() => setCancelling(next)}>
                Cancel visit
              </Button>
            </NextVisitCard>
          ) : (
            <Card as="section" className="visits__none" aria-label="Your next visit">
              <h2>Nothing booked yet</h2>
              <p>Choose a therapist and a time that suits you.</p>
              <span className="visits__faces" aria-hidden="true">
                {state.therapists.map((item) => (
                  <Portrait key={item.id} name={item.displayName} portrait={item.portrait} size="md" />
                ))}
              </span>
              {book(true)}
            </Card>
          )}

          {later.length ? (
            <Card as="section" className="later" aria-labelledby="later-title">
              <h2 id="later-title" className="title-md">
                Also coming up
              </h2>
              <ul>
                {later.map((visit) => {
                  const therapist = therapistOf(visit)
                  return (
                    <li key={visit.id}>
                      <Portrait name={therapist?.displayName ?? 'Therapist'} portrait={therapist?.portrait} size="sm" />
                      <strong>{visitWhen(visit, now)}</strong>
                      <span className="past__length">
                        {minutesLabel(visit.durationMinutes)} with {therapist?.preferredName ?? 'your therapist'}
                      </span>
                      <Button
                        variant="ghost"
                        onClick={() => setCancelling(visit)}
                        aria-label={`Cancel visit on ${fmtDay(visit.startsAt)} at ${fmtTime(visit.startsAt)}`}
                      >
                        Cancel
                      </Button>
                    </li>
                  )
                })}
              </ul>
            </Card>
          ) : null}
        </div>

        {past.length ? <PastVisits visits={past} /> : null}
      </div>

      <Modal
        open={cancelling !== null}
        onOpenChange={(open) => (open ? undefined : setCancelling(null))}
        title="Cancel this visit?"
        description={
          cancelling
            ? `${visitWhen(cancelling, now)} with ${therapistOf(cancelling)?.preferredName ?? 'your therapist'}. The time is released for someone else.`
            : undefined
        }
      >
        <div className="visits__confirm">
          <Button variant="secondary" onClick={() => setCancelling(null)}>
            Keep visit
          </Button>
          <Button variant="danger" onClick={confirmCancel}>
            Yes, cancel it
          </Button>
        </div>
      </Modal>
    </div>
  )
}
