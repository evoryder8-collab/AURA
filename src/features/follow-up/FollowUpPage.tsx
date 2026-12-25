import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Button } from '@/components/design-system/Button'
import { Textarea } from '@/components/design-system/FormField'
import type { DemoClient, DemoState } from '@/data/demo/model'
import { getAppointment, getClient, getTherapist, sessionPointsFor } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { areaLabel, type FollowUpResponse, type SessionResponse } from '@/domain/care'
import { useAuth } from '@/features/auth/auth-context'
import { HeatScale } from '@/features/check-in/HeatScale'
import { whoSees } from '@/features/check-in/whoSees'
import { dayPhrase } from '@/lib/formatting/time'
import { healthDataShared } from '@/lib/security/demoConsent'
import { FeelingFace } from './FeelingFace'
import { RESPONSES, responseLabel } from './responses'
import './follow-up.css'

/** The day after a visit: one face is the whole answer, the rest is there for who wants to say more. */
export function FollowUpPage() {
  const { appointmentId } = useParams()
  const auth = useAuth()
  const handed = (useLocation().state as { response?: SessionResponse } | null)?.response
  const state = useDemoStore()
  const appointment = getAppointment(state, appointmentId)
  const client = getClient(state, auth.demoClientId ?? undefined)
  const therapist = getTherapist(state, appointment?.therapistId)
  const existing = state.followUps.find((item) => item.appointmentId === appointmentId)
  const [response, setResponse] = useState<SessionResponse | null>(RESPONSES.find((value) => value === handed) ?? null)
  const [scores, setScores] = useState<Record<string, number>>({})
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  if (!appointment || !client || appointment.clientId !== client.id) {
    return (
      <main id="main-content" className="follow">
        <p className="empty">This visit isn’t available to you.</p>
      </main>
    )
  }
  if (existing) return <Answered state={state} client={client} answer={existing} />

  const points = sessionPointsFor(state, appointment)
  const save = () => {
    if (response === null) {
      setError('Tap the face that fits best first.')
      return
    }
    try {
      state.recordFollowUp({
        appointmentId: appointment.id,
        response,
        selections: points.flatMap((point) => {
          const pain = scores[point.area]
          return pain === undefined ? [] : [{ region: point.region, side: point.side, pain }]
        }),
        ...(note.trim() ? { note: note.trim() } : {}),
      })
    } catch {
      setError('This could not be saved. Everything you entered is still here, so please try again.')
    }
  }

  return (
    <main id="main-content" className="follow">
      <div className="follow__ask">
        <header className="follow__top">
          <Link to="/client/home" className="icon-button" aria-label="Close">
            <X size={22} aria-hidden="true" />
          </Link>
          <h1>How do you feel compared with before your visit?</h1>
          <p>
            You saw {therapist?.preferredName ?? 'your therapist'} {dayPhrase(appointment.startsAt)}.
          </p>
        </header>

        <div className="follow__faces" role="radiogroup" aria-label="How you feel compared with before your visit" data-chosen={response !== null || undefined}>
          {RESPONSES.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="response"
                checked={response === value}
                onChange={() => {
                  setResponse(value)
                  setError('')
                }}
              />
              <FeelingFace response={value} size={60} />
              <span>{responseLabel(value)}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="follow__more">
        {points.length ? (
          <section className="follow__areas" aria-labelledby="follow-areas">
            <h2 id="follow-areas">
              And {points.length > 1 ? 'these spots' : 'this spot'} now? <small>Optional</small>
            </h2>
            {points.map((point) => {
              const label = areaLabel(point.region, point.side)
              return (
                <HeatScale
                  key={point.area}
                  label={`Pain in ${label} now, 0 to 10`}
                  heading={
                    <>
                      {label} <small>{point.pain} before the visit</small>
                    </>
                  }
                  value={scores[point.area] ?? null}
                  last={point.pain}
                  onChange={(value) => setScores((current) => ({ ...current, [point.area]: value }))}
                />
              )
            })}
          </section>
        ) : null}
        <label className="field">
          <span className="field__label">Anything to add?</span>
          <Textarea rows={2} maxLength={280} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
      </div>

      <footer className="follow__save">
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <Button size="lg" fullWidth onClick={save}>
          {healthDataShared(client) && therapist ? `Send to ${therapist.preferredName}` : 'Save'}
        </Button>
      </footer>
    </main>
  )
}

function Answered({ state, client, answer }: { state: DemoState; client: DemoClient; answer: FollowUpResponse }) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => root.current?.focus({ preventScroll: true }), [])
  return (
    <main id="main-content" className="follow follow--done">
      <div ref={root} className="follow__done rise" role="status" tabIndex={-1}>
        <FeelingFace response={answer.response} size={112} />
        <h1>{responseLabel(answer.response)}</h1>
        <p>Thank you, that is in your record. {whoSees(state, client, Date.now())}</p>
        <Link className="button button--primary button--lg" to="/client/home">
          Done
        </Link>
      </div>
    </main>
  )
}
