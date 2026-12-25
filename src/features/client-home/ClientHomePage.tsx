import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '@/components/design-system/Card'
import { Portrait } from '@/components/ui/Portrait'
import { clientAppointments, clientBonus, clientObservations, followUpOpen, getClient, getTherapist, nextAppointment } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { useAuth } from '@/features/auth/auth-context'
import { whoSees } from '@/features/check-in/whoSees'
import { NextVisitCard } from '@/features/visits/NextVisitCard'
import { daysBetween, fmtLongDay, greeting } from '@/lib/formatting/time'
import { healthDataShared } from '@/lib/security/demoConsent'
import { useNow } from '@/lib/useNow'
import { FollowUpAsk, ReportAsk } from './Asks'
import { ExtraCare } from './ExtraCare'
import { FirstEntryHero, HomeHero } from './HomeHero'
import { QuickLog, QuickLogSaved } from './QuickLog'
import { homeStory } from './homeStory'
import './client-home.css'

/** How am I doing, when is my next visit, and the one thing asked of me now. */
export function ClientHomePage() {
  const clientId = useAuth().demoClientId ?? ''
  const state = useDemoStore()
  const clock = useNow()
  const [trying, setTrying] = useState<number | null>(null)
  const [justSaved, setJustSaved] = useState(false)
  const client = getClient(state, clientId)
  const observations = useMemo(() => clientObservations(state, clientId), [state, clientId])
  // An entry saved seconds ago is newer than the clock, which only ticks once a minute.
  const now = Math.max(clock, ...observations.map((item) => Date.parse(item.recordedAt)))
  const story = useMemo(() => homeStory(state, clientId, now), [state, clientId, now])
  if (!client) return null

  const appointments = clientAppointments(state, clientId)
  const upcoming = nextAppointment(appointments, now)
  const therapist = getTherapist(state, upcoming?.therapistId)
  const checkIn = Boolean(upcoming && !upcoming.arrival && daysBetween(now, upcoming.startsAt) === 0)
  const followUp = appointments.find((item) => followUpOpen(state, item, now))
  const report = state.reports.find((item) => item.clientId === clientId && item.status === 'awaiting_consent')
  const nameOf = (id: string | undefined) => getTherapist(state, id)?.preferredName ?? 'Your therapist'
  const loggedToday = observations.some((item) => daysBetween(item.observedAt, now) === 0)

  // One request at a time, the one that closes soonest first. Checking in stands on the visit it belongs to.
  const ask = justSaved ? (
    <QuickLogSaved sentence={whoSees(state, client, now)} />
  ) : followUp ? (
    <FollowUpAsk visit={followUp} therapist={nameOf(followUp.therapistId)} />
  ) : checkIn ? null : report ? (
    <ReportAsk report={report} therapist={nameOf(report.preparedBy)} />
  ) : story && !loggedToday ? (
    <QuickLog
      clientId={clientId}
      story={story}
      onTry={setTrying}
      onSaved={() => {
        setTrying(null)
        setJustSaved(true)
      }}
    />
  ) : null

  return (
    <div className="page home">
      <header className="home__hello rise">
        <h1>
          {greeting(now)}, <span className="gradient-text gradient-text--dawn">{client.preferredName}</span>
        </h1>
        <p>{fmtLongDay(now)}</p>
      </header>
      <div className="home__grid">
        {story ? <HomeHero figure={client.figure} story={story} trying={trying} now={now} /> : <FirstEntryHero figure={client.figure} checkIn={checkIn} therapist={healthDataShared(client) ? (therapist?.preferredName ?? null) : null} />}
        <div className="home__side">
          {upcoming ? (
            <NextVisitCard visit={upcoming} therapist={therapist} now={now} checkIn={checkIn} />
          ) : (
            <Card as="section" className="home__unbooked" aria-label="Your next visit">
              <h2>Nothing booked yet</h2>
              <span className="home__faces" aria-hidden="true">
                {state.therapists.map((item) => (
                  <Portrait key={item.id} name={item.displayName} portrait={item.portrait} size="lg" />
                ))}
              </span>
              <Link className="button button--secondary button--md" to="/client/visits/book">
                Book a visit
              </Link>
            </Card>
          )}
          {ask}
          <ExtraCare bonus={clientBonus(state, clientId)} therapists={state.therapists} now={now} />
        </div>
      </div>
    </div>
  )
}
