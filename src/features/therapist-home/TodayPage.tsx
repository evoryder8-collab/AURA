import { AlertTriangle, ChevronRight, Timer } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import type { DemoAppointment, DemoState } from '@/data/demo/model'
import { getClient, getTherapist, isUpcoming, practiceOverview, therapistAppointments, timerLeftRunning, type ClientSummary } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { looksFirst, SESSION_RESPONSE_LABEL } from '@/domain/care'
import { useAuth } from '@/features/auth/auth-context'
import { ClientRow } from '@/features/clients/ClientRow'
import { daysBetween, dayPhrase, fmtDay, fmtLongDay, fmtTime, greeting, spanLabel, unbroken } from '@/lib/formatting/time'
import { reportRefusal } from '@/lib/security/demoConsent'
import { useNow } from '@/lib/useNow'
import { NextVisit } from './NextVisit'
import { TheDay } from './TheDay'
import './today.css'

/** Rows shown here at most, unless more clients than that have a reason to be looked at first. */
const GLANCE = 6

export function TodayPage() {
  const auth = useAuth()
  const therapistId = auth.demoTherapistId ?? ''
  const state = useDemoStore()
  const therapist = getTherapist(state, therapistId)
  const now = useNow(state)
  const appointments = useMemo(() => therapistAppointments(state, therapistId), [state, therapistId])
  // A timer nobody stopped is not the session she is in: it gets its own notice, and the day carries on around it.
  const leftRunning = appointments.flatMap((item) => {
    const timer = timerLeftRunning(item, now)
    return timer ? [{ item, timer }] : []
  })
  const settled = (item: DemoAppointment) => !leftRunning.some((entry) => entry.item === item)
  const next = appointments.find((item) => isUpcoming(item, now) && settled(item))
  const wrapUps = appointments.filter((item) => item.session?.finishedAt && item.status !== 'completed' && settled(item))

  return (
    <div className="page today">
      <header className="today__top rise">
        <h1 className="title-lg">
          {greeting(now)}, <span className="gradient-text gradient-text--dawn">{therapist?.preferredName}</span>
        </h1>
        <p>{fmtLongDay(now)}</p>
      </header>

      {leftRunning.map(({ item, timer }) => (
        <Link key={item.id} to={`/therapist/session/${item.id}${timer.stopped ? '/finish' : ''}`} className="card card--concern today__notice rise">
          <AlertTriangle size={24} aria-hidden="true" />
          <span>
            <strong>{getClient(state, item.clientId)?.preferredName}’s session timer was left running.</strong>{' '}
            {timer.stopped
              ? `It ran for ${spanLabel(timer.minutes)}. Set when the session really ended.`
              : `It has been running for ${spanLabel(timer.minutes)}, since ${fmtDay(timer.startedAt)} at ${fmtTime(timer.startedAt)}. Finish it and set when the session really ended.`}
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>
      ))}

      {wrapUps.map((item) => (
        <Link key={item.id} to={`/therapist/session/${item.id}/finish`} className="card card--gold today__notice rise">
          <Timer size={24} aria-hidden="true" />
          <span>Confirm extra care for {getClient(state, item.clientId)?.preferredName}’s session to finish it.</span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>
      ))}

      {next ? <NextVisit appointment={next} state={state} now={now} /> : <EmptyDay />}
      <TheDay appointments={appointments} nextId={next?.id} state={state} now={now} />
      <Glance therapistId={therapistId} exceptId={next?.clientId} state={state} now={now} />
    </div>
  )
}

function EmptyDay() {
  return (
    <section className="next next--empty card card--hero">
      <h2 className="title-lg">A clear calendar</h2>
      <p className="lead">New bookings appear here with what your client recorded since you last saw them.</p>
      <Link to="/therapist/calendar" className="button button--primary button--lg">
        Open calendar
      </Link>
    </section>
  )
}

/** Clients with a reason to look first, then whoever comes next, and under them what has just come in. */
function Glance({ therapistId, exceptId, state, now }: { therapistId: string; exceptId: string | undefined; state: DemoState; now: number }) {
  const { clients } = practiceOverview(state, therapistId, now)
  if (!clients.length) return null
  // The client at the top of the screen is not told twice.
  const others = clients.filter((item) => item.client.id !== exceptId)
  const first = others.filter((item) => looksFirst(item.attention))
  const then = others.filter((item) => !looksFirst(item.attention)).slice(0, Math.max(0, GLANCE - first.length))
  const news = newsFor(state, therapistId, clients, now)
  const rows = (items: readonly ClientSummary[]) => (
    <ul className="client-list">
      {items.map((summary) => (
        <li key={summary.client.id}>
          <ClientRow summary={summary} state={state} therapistId={therapistId} now={now} />
        </li>
      ))}
    </ul>
  )
  return (
    <>
      {others.length ? (
        <section className="card today__clients" aria-labelledby="glance-title">
          <div className="today__head">
            <h2 id="glance-title" className="title-md">
              {first.length ? `${first.length} ${first.length === 1 ? 'client' : 'clients'} to look at first` : 'Your clients at a glance'}
            </h2>
            <Link to="/therapist/clients" className="today__link">
              All {clients.length}
              <span className="visually-hidden"> clients</span>
            </Link>
          </div>
          {first.length ? rows(first) : null}
          {first.length && then.length ? <h3 className="today__then">Then, by next visit</h3> : null}
          {rows(then)}
        </section>
      ) : null}
      {news.length ? (
        <section className="card card--flat today__news" aria-labelledby="news-title">
          <h2 id="news-title" className="title-md">
            New from your clients
          </h2>
          <ul>
            {news.map(({ id, to, title, detail }) => (
              <li key={id}>
                <Link to={to}>
                  <strong>{title}</strong>
                  <span>{detail}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}

/**
 * Reports a client has answered or still has to, then the replies of the last two days, all from clients who
 * share health details. Replies that are already a reason in the list above are left out.
 */
function newsFor(state: DemoState, therapistId: string, clients: readonly ClientSummary[], now: number) {
  const reports = state.reports
    .filter((report) => report.preparedBy === therapistId && report.status !== 'draft' && report.status !== 'withdrawn')
    .flatMap((report) => {
      const from = clients.find((item) => item.client.id === report.clientId)
      if (!from || reportRefusal(from.client)) return []
      return {
        id: report.id,
        to: `/therapist/clients/${report.clientId}/report/${report.id}`,
        title: `${from.client.preferredName}’s report`,
        detail: report.status === 'consented' ? 'Agreed and ready to download' : 'Waiting for the client to agree',
      }
    })
  const replies = state.followUps
    .flatMap((reply) => {
      const from = clients.find((item) => item.client.id === reply.clientId)
      const told = from?.attention?.kind === 'worse_next_day' && from.attention.at === reply.respondedAt
      return from?.healthShared && !told && daysBetween(reply.respondedAt, now) <= 2 ? [{ reply, name: from.client.preferredName }] : []
    })
    .sort((a, b) => b.reply.respondedAt.localeCompare(a.reply.respondedAt))
    .slice(0, 4)
    .map(({ reply, name }) => ({
      id: reply.id,
      to: `/therapist/clients/${reply.clientId}`,
      title: `${name} felt ${SESSION_RESPONSE_LABEL[`${reply.response}`].toLocaleLowerCase()}`,
      detail: `The day after the visit, sent ${unbroken(dayPhrase(reply.respondedAt, now))}`,
    }))
  return [...reports, ...replies]
}
