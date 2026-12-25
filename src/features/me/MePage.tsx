import { Check, LogOut, Settings } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/design-system/Button'
import { Card } from '@/components/design-system/Card'
import { Portrait } from '@/components/ui/Portrait'
import { clientAppointments, clientBonus } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { therapistsForClient } from '@/data/demo/team'
import type { BodyFigure } from '@/domain/care'
import { useAuth } from '@/features/auth/auth-context'
import { bodyPicture } from '@/features/body/views'
import { ConsentSection } from '@/features/consent/ConsentSection'
import { ProgressPhotos } from '@/features/photos/ProgressPhotos'
import { ClientReportsList } from '@/features/reports/ClientReportsList'
import { ResetDemoData } from '@/features/settings/ResetDemoData'
import { fmtDate, minutesLabel } from '@/lib/formatting/time'
import './me.css'

const FIGURES: ReadonlyArray<{ figure: BodyFigure; label: string }> = [
  { figure: 'female', label: 'Female' },
  { figure: 'male', label: 'Male' },
]

/** Who cares for this client, what AURA may do with their records, and which body it draws. */
export function MePage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const clients = useDemoStore((state) => state.clients)
  const therapists = useDemoStore((state) => state.therapists)
  const appointments = useDemoStore((state) => state.appointments)
  const bonusCredits = useDemoStore((state) => state.bonusCredits)
  const setFigure = useDemoStore((state) => state.setFigure)
  const client = clients.find((item) => item.id === auth.demoClientId)

  const signOut = async () => {
    await auth.signOut()
    navigate('/')
  }

  if (!client) {
    return (
      <div className="page">
        <div className="empty" role="alert">
          <strong>This profile is not available.</strong>
          <span>Sign out and choose a demo client again.</span>
          <Button variant="secondary" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    )
  }

  const team = therapistsForClient({ therapists, clients }, client.id)
  const completed = clientAppointments({ appointments }, client.id).filter((item) => item.status === 'completed')
  const extra = new Map(clientBonus({ bonusCredits }, client.id).byTherapist.map((item) => [item.therapistId, item.minutes]))

  return (
    <div className="page me">
      <header className="me__hero">
        <h1>{client.displayName}</h1>
        <p>
          Fictional demo client, with AURA since <span className="nowrap">{fmtDate(client.createdAt)}</span>
        </p>
      </header>

      <div className="me__columns">
        <div className="me__column">
          <Card as="section" title="Your care team" aria-label="Your care team">
            {team.length ? (
              <ul className="me__team">
                {team.map((therapist) => {
                  const visits = completed.filter((item) => item.therapistId === therapist.id).length
                  const minutes = extra.get(therapist.id) ?? 0
                  return (
                    <li key={therapist.id}>
                      <Portrait name={therapist.displayName} portrait={therapist.portrait} size="md" />
                      <p>
                        <strong>{therapist.displayName}</strong>
                        <span>{therapist.professionalTitle.replace(' · ', ', ')}</span>
                        <span className="me__shared">
                          {visits === 0 ? 'No visits yet' : visits === 1 ? '1 visit' : `${visits} visits`}
                          {minutes > 0 ? (
                            <>
                              , <b className="nowrap">{minutesLabel(minutes).replace('minute', 'free extra minute')}</b>
                            </>
                          ) : null}
                        </span>
                      </p>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="muted">No therapist is linked to your record yet.</p>
            )}
          </Card>

          <ProgressPhotos client={client} />

          {/* The reports list brings its own heading and explanation. */}
          <Card as="div">
            <ClientReportsList clientId={client.id} />
          </Card>

          <Card as="section" title="Body shown" aria-label="Body shown">
            <p className="muted">Which figure AURA draws for you. It changes nothing else.</p>
            <div className="me__figures" role="group" aria-label="Body shown">
              {FIGURES.map(({ figure, label }) => (
                <button key={figure} type="button" aria-pressed={client.figure === figure} onClick={() => setFigure(client.id, figure)}>
                  <img src={bodyPicture(figure, 'front.webp')} alt="" draggable={false} />
                  <span>
                    {client.figure === figure ? <Check size={18} strokeWidth={2.8} aria-hidden="true" /> : null}
                    {label}
                  </span>
                </button>
              ))}
            </div>
          </Card>
        </div>

        <div className="me__column">
          <Card as="section" title="Consent" aria-label="Consent">
            <p className="muted">You decide what AURA may do with your records, and you can change your mind at any time.</p>
            <ConsentSection client={client} />
          </Card>

          <Card as="section" title="Account and demo" aria-label="Account and demo">
            <div className="me__account">
              <Link className="button button--secondary button--md" to="/client/settings">
                <Settings size={18} aria-hidden="true" /> Settings
              </Link>
              <Button variant="secondary" icon={<LogOut size={18} aria-hidden="true" />} onClick={() => void signOut()}>
                Sign out
              </Button>
            </div>
            <ResetDemoData />
          </Card>
        </div>
      </div>
    </div>
  )
}
