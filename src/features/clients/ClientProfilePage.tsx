import { ArrowLeft, Stethoscope } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Portrait } from '@/components/ui/Portrait'
import { Segmented } from '@/components/ui/Segmented'
import { clientSummary, getTherapist } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { therapistCanAccessClient, therapistsForClient } from '@/data/demo/team'
import { useAuth } from '@/features/auth/auth-context'
import { ProgressPhotos } from '@/features/photos/ProgressPhotos'
import { ProgressExplorer } from '@/features/progress/ProgressExplorer'
import { canRunSession } from '@/features/session/sessionAccess'
import { serviceName } from '@/features/visits/slots'
import { VisitAction } from '@/features/visits/VisitAction'
import { fmtTime, minutesLabel, relativeDay, unbroken } from '@/lib/formatting/time'
import { reportRefusal } from '@/lib/security/demoConsent'
import { useNow } from '@/lib/useNow'
import { ProfileHistory } from './ProfileHistory'
import { ProfileNotes } from './ProfileNotes'
import { ProfileOverview } from './ProfileOverview'
import './profile.css'

type Tab = 'overview' | 'history' | 'progress' | 'notes'

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })

function ageOf(dateOfBirth: string, now: number) {
  const [year, month, day] = dateOfBirth.split('-').map(Number)
  if (!year || !month || !day) return null
  const today = new Date(now)
  const before = today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)
  return today.getFullYear() - year - (before ? 1 : 0)
}

export function ClientProfilePage() {
  const { clientId = '' } = useParams()
  const auth = useAuth()
  const state = useDemoStore()
  const now = useNow(state)
  const [tab, setTab] = useState<Tab>('overview')
  const therapistId = auth.demoTherapistId ?? ''
  const summary = therapistCanAccessClient(state, auth.demoTherapistId, clientId) ? clientSummary(state, clientId, now) : null
  const back = (
    <Link to="/therapist/clients" className="back-link">
      <ArrowLeft size={18} aria-hidden="true" /> Clients
    </Link>
  )

  if (!summary) {
    return (
      <div className="page">
        {back}
        <p className="empty">This client isn’t assigned to you.</p>
      </div>
    )
  }

  const { client, healthShared, nextVisit } = summary
  const age = ageOf(client.dateOfBirth, now)
  const team = therapistsForClient(state, clientId)
  const own = canRunSession(nextVisit ?? undefined, therapistId)

  return (
    <div className="page profile">
      {back}
      <header className="profile__head">
        <div className="profile__identity">
          <Portrait name={client.displayName} size="lg" />
          <div>
            <h1 className="title-lg">{client.displayName}</h1>
            <p className="profile__about" aria-label="Care team">
              {age === null ? 'Sees' : `${age} years old, sees`} {list.format(team.map((member) => (member.id === therapistId ? 'you' : member.preferredName)))}
            </p>
          </div>
        </div>
        <div className="profile__next">
          <p>
            {nextVisit ? (
              <>
                <strong>
                  {relativeDay(nextVisit.startsAt, now)} <span className="num">{fmtTime(nextVisit.startsAt)}</span>
                </strong>{' '}
                {serviceName(nextVisit.sessionType)}, {unbroken(minutesLabel(nextVisit.durationMinutes))}
                {own ? '' : ` with ${getTherapist(state, nextVisit.therapistId)?.preferredName ?? 'a colleague'}`}
              </>
            ) : (
              'No visit booked'
            )}
          </p>
          <div className="profile__actions">
            {nextVisit && own ? <VisitAction appointment={nextVisit} now={now} /> : null}
            {reportRefusal(client) ? null : (
              <Link className="button button--secondary button--lg" to={`/therapist/clients/${client.id}/report`}>
                <Stethoscope size={20} aria-hidden="true" /> Prepare report for a doctor
              </Link>
            )}
          </div>
        </div>
      </header>

      <Segmented
        className="profile__tabs"
        label="Client sections"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'history', label: 'History' },
          { value: 'progress', label: 'Progress' },
          { value: 'notes', label: 'Notes' },
        ]}
      />

      {tab === 'overview' ? (
        <>
          <ProfileOverview summary={summary} state={state} therapistId={therapistId} now={now} onHistory={() => setTab('history')} />
          <ProgressPhotos client={client} />
        </>
      ) : null}
      {tab === 'history' ? <ProfileHistory clientId={client.id} healthShared={healthShared} state={state} now={now} /> : null}
      {tab === 'progress' ? (
        healthShared ? (
          <ProgressExplorer clientId={client.id} audience="therapist" />
        ) : (
          <p className="empty">{client.preferredName} keeps health details private, so there is no progress to show here.</p>
        )
      ) : null}
      {tab === 'notes' ? <ProfileNotes clientId={client.id} state={state} therapistId={therapistId} /> : null}
    </div>
  )
}
