import { FileText } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CometTracks, JourneyCurve } from '@/components/charts'
import { Badge } from '@/components/design-system/Badge'
import { PainChip } from '@/components/ui/PainChip'
import { Segmented } from '@/components/ui/Segmented'
import type { DemoState } from '@/data/demo/model'
import { clientAppointments, clientBonus, clientObservations, getTherapist, type ClientSummary } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { OBSERVATION_SOURCE_LABEL, areaKeyLabel, areaLabel, changeAmount, easeTrend, lastReportedAt, latestByArea } from '@/domain/care'
import { BodyStage, type BodyMarker } from '@/features/body/BodyStage'
import { dayPhrase, daysBetween, fmtDay, fmtShortDate, minutesLabel, unbroken, whenPhrase } from '@/lib/formatting/time'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { BodyFocus } from './BodyFocus'
import { Fact, LastNoteFact, LastVisitFact } from './Facts'
import { strongestFace } from './framing'
import { Story, Words } from './Story'

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })
const REPORT_STATUS = {
  consented: ['Consent given', 'favourable'],
  awaiting_consent: ['Awaiting consent', 'pending'],
  withdrawn: ['Withdrawn', 'neutral'],
  draft: ['Draft', 'neutral'],
} as const

/** What a therapist reads in the half minute before the door opens. */
export function ProfileOverview({ summary, state, therapistId, now, onHistory }: { summary: ClientSummary; state: DemoState; therapistId: string; now: number; onHistory: () => void }) {
  const { client, healthShared, areaLabel: storyLabel, trend, series } = summary
  const wide = useMediaQuery('(min-width: 1000px)')
  // Narrower than this, L and R would stand on the hands.
  const roomy = useMediaQuery('(min-width: 1360px)')
  const setFigure = useDemoStore((store) => store.setFigure)
  const observations = healthShared ? clientObservations(state, client.id) : []
  // Recent means recorded or confirmed as still accurate in the last 30 days; the score keeps its own date.
  const latest = [...latestByArea(observations, state.confirmations.filter((item) => item.clientId === client.id)).values()]
    .filter((point) => daysBetween(lastReportedAt(point, now), now) <= 30 && point.pain > 0)
    .sort((a, b) => b.pain - a.pain)
  const markers: BodyMarker[] = latest.map((point) => ({ area: point.area, pain: point.pain, label: areaLabel(point.region, point.side) }))
  const words = [...observations].sort((a, b) => b.observedAt.localeCompare(a.observedAt)).find((entry) => entry.note)
  const from = trend?.first.at ? Date.parse(trend.first.at) : 0
  const visits = clientAppointments(state, client.id)
    .filter((item) => item.status === 'completed' && Date.parse(item.startsAt) >= from)
    .map((item) => {
      const therapist = getTherapist(state, item.therapistId)
      return { id: item.id, at: Date.parse(item.startsAt), name: therapist?.preferredName ?? 'a colleague', portrait: therapist?.portrait }
    })
  const reports = state.reports.filter((report) => report.clientId === client.id)
  const bonus = clientBonus(state, client.id)
  const givenBy = (id: string | undefined) => (id === therapistId ? 'you' : (getTherapist(state, id)?.preferredName ?? 'a colleague'))
  const bodyLabel = `${client.preferredName}’s reported areas`

  return (
    <div className="profile__overview">
      <section className="card card--hero brief" aria-label={`${client.preferredName} in brief`}>
        <div className="brief__grid">
          <Story className="brief__story" summary={summary} points={latest} now={now} curve={false}>
            {words ? <Words name={client.preferredName} entry={words} now={now} /> : null}
          </Story>
          <div className="brief__body">
            {/* The scores stand on the body; the words beside it and the list below name the areas. */}
            {wide ? (
              <BodyStage figure={client.figure} face={strongestFace(client.figure, markers)} variant="compact" markers={markers} label={bodyLabel} callouts={false} showSides={roomy} />
            ) : (
              <BodyFocus figure={client.figure} markers={markers} label={bodyLabel} live={false} />
            )}
          </div>
          <Facts summary={summary} state={state} therapistId={therapistId} now={now} quoted={words?.note ? [words.note] : []} />
        </div>
      </section>

      {trend && trend.count > 1 ? (
        <section className="card" aria-labelledby="journey-title">
          <h2 id="journey-title" className="title-md">
            {trend.count} entries and {visits.length} {visits.length === 1 ? 'visit' : 'visits'} since {unbroken(fmtShortDate(trend.first.at))}
          </h2>
          <JourneyCurve
            label={`${storyLabel} pain since ${fmtShortDate(trend.first.at)}`}
            entries={series.map((point) => ({ id: String(point.at), ...point }))}
            visits={visits}
            now={now}
            height={wide ? 330 : 280}
          />
        </section>
      ) : null}

      <div className="profile__details">
        <section className="card" aria-labelledby="latest-areas">
          <h2 id="latest-areas" className="title-md">
            Latest by area, last 30 days
          </h2>
          {healthShared ? (
            <ul className="list profile__latest">
              {latest.map((point) => (
                <li key={point.area}>
                  <div>
                    <strong>{areaKeyLabel(point.area)}</strong>
                    <span>
                      {OBSERVATION_SOURCE_LABEL[point.source]} {unbroken(whenPhrase(point.observedAt, now))}
                      {lastReportedAt(point, now) > Date.parse(point.observedAt) ? `, confirmed at arrival ${unbroken(dayPhrase(lastReportedAt(point, now), now))}` : null}
                    </span>
                    {point.note && point.note !== words?.note ? <span className="timeline__quote">“{point.note}”</span> : null}
                  </div>
                  <PainChip score={point.pain} />
                </li>
              ))}
              {latest.length ? null : <li>No discomfort recorded in the last 30 days.</li>}
            </ul>
          ) : (
            <p className="muted">{client.preferredName} keeps health details private.</p>
          )}
          <button type="button" className="link-button" onClick={onHistory}>
            Full history
          </button>
        </section>

        <section className="card profile__quiet" aria-label="Care and record">
          <p>
            Extra care across visits: <strong>{minutesLabel(bonus.lifetimeMinutes)}</strong>
            {bonus.byTherapist.length === 1
              ? ` from ${givenBy(bonus.byTherapist[0]?.therapistId)}`
              : bonus.byTherapist.length
                ? `, ${list.format(bonus.byTherapist.map((item) => unbroken(`${item.minutes} from ${givenBy(item.therapistId)}`)))}`
                : ''}
          </p>
          {reports.length ? (
            <div>
              <h2 className="profile__subtitle">Reports for a doctor</h2>
              <ul className="list">
                {reports.map((report) => {
                  const [word, tone] = REPORT_STATUS[report.status]
                  return (
                    <li key={report.id} className="profile__report">
                      <Link to={`/therapist/clients/${client.id}/report/${report.id}`}>
                        <FileText size={20} aria-hidden="true" />
                        <span>
                          {report.recipient}, {unbroken(fmtDay(report.updatedAt))}
                        </span>
                        <Badge tone={tone}>{word}</Badge>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}
          <div>
            <h2 className="profile__subtitle">Body shown</h2>
            <p className="muted">Which figure to draw for {client.preferredName}. It changes the picture and nothing else.</p>
            <Segmented
              label="Body shown"
              value={client.figure}
              onChange={(figure) => setFigure(client.id, figure)}
              options={[
                { value: 'female', label: 'Female' },
                { value: 'male', label: 'Male' },
              ]}
            />
          </div>
        </section>
      </div>
    </div>
  )
}

/** The goal, the last visit and the latest private note: what the body cannot show. */
function Facts({ summary, state, therapistId, now, quoted }: { summary: ClientSummary; state: DemoState; therapistId: string; now: number; quoted: readonly string[] }) {
  const { client, healthShared } = summary
  const goal = healthShared ? state.goals.filter((item) => item.clientId === client.id && item.status !== 'paused').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] : undefined
  const scores = goal ? state.goalScores.filter((item) => item.goalId === goal.id) : []
  const ease = scores.length ? easeTrend(scores) : null
  return (
    <div className="brief__facts">
      {goal ? (
        <Fact title="Goal">
          {ease ? (
            <CometTracks
              label="Ease of the goal"
              ends={['Not possible', 'Easy']}
              rows={[
                {
                  id: goal.id,
                  label: goal.wording,
                  first: { place: ease.first.value / 10, text: String(ease.first.value) },
                  latest: { place: ease.latest.value / 10, text: String(ease.latest.value) },
                  change: ease.count > 1 && ease.direction !== 'same' ? `${Math.abs(ease.change)} points ${ease.direction === 'higher' ? 'easier' : 'harder'}` : changeAmount(ease),
                },
              ]}
            />
          ) : (
            <p>{goal.wording}</p>
          )}
        </Fact>
      ) : null}
      <LastVisitFact summary={summary} state={state} therapistId={therapistId} now={now} quoted={quoted} />
      <LastNoteFact clientId={client.id} state={state} therapistId={therapistId} />
    </div>
  )
}
