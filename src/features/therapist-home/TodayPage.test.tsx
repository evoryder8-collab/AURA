import { act, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CLIENT_IDS, DEMO_THERAPIST_IDS } from '@/data/demo/fixtures'
import { clientSummary, isUpcoming, therapistAppointments } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { AuthContext } from '@/features/auth/auth-context'
import { SettingsPage } from '@/features/settings/SettingsPages'
import { dayKey, fmtTime } from '@/lib/formatting/time'
import { demoAuth, renderPage, resetDemoStore } from '@/test/renderWithDemo'
import { TodayPage } from './TodayPage'

const pratana = DEMO_THERAPIST_IDS.amara
const wassana = DEMO_THERAPIST_IDS.sora
const start = new Date('2026-11-23T09:00:00.000Z')
const weekLater = new Date(start.getTime() + 7 * 24 * 60 * 60_000)

/** Pratana starts a 90-minute session with Noa (her client, not Wassana's) and nobody stops the timer. */
function leaveTimerRunning() {
  const id = useDemoStore.getState().addAppointment({
    clientId: DEMO_CLIENT_IDS.noa,
    therapistId: pratana,
    startsAt: start.toISOString(),
    durationMinutes: 90,
    sessionType: 'Deep restorative massage',
    status: 'confirmed',
    intakeStatus: 'complete',
    room: 'Garden room',
  })
  useDemoStore.getState().startSession(id, start.toISOString())
  return id
}

const today = (therapistId: string) =>
  renderPage(<TodayPage />, { path: '/therapist/today', url: '/therapist/today', auth: demoAuth('therapist', therapistId) })

const activityLog = (therapistId: string) => {
  const view = render(
    <AuthContext.Provider value={demoAuth('therapist', therapistId)}>
      <MemoryRouter>
        <SettingsPage role="therapist" />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return { ...view, log: within(screen.getByRole('region', { name: 'Activity log' })) }
}

describe('Today at a glance', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-23T07:00:00.000Z') })
    resetDemoStore(new Date('2026-11-23T07:00:00.000Z'))
  })
  afterEach(() => vi.useRealTimers())

  /** The client whose visit is next, as the store has it. */
  const nextUp = () => {
    const state = useDemoStore.getState()
    const visit = therapistAppointments(state, pratana).find((item) => isUpcoming(item, Date.now()))
    const summary = visit && clientSummary(state, visit.clientId, Date.now())
    if (!visit || !summary) throw new Error('The demo has no next visit for Pratana')
    return { visit, summary }
  }

  it('answers who is next, when, where it hurts and what changed, with one way on', () => {
    const { visit, summary } = nextUp()
    today(pratana)
    const hero = within(screen.getByRole('region', { name: summary.client.displayName }))
    expect(hero.getByText(fmtTime(visit.startsAt))).toBeInTheDocument()
    expect(hero.getByRole('heading', { name: summary.areaLabel ?? 'none' })).toBeInTheDocument()
    expect(hero.getByText(`From ${summary.trend?.first.value} to ${summary.trend?.latest.value} out of 10`, { exact: false })).toBeInTheDocument()
    expect(hero.getByRole('link', { name: 'Begin arrival' })).toHaveAttribute('href', `/therapist/arrival/${visit.id}`)
  })

  it('puts reading up on the client before their arrival while the visit is still days away', () => {
    const { visit, summary } = nextUp()
    vi.setSystemTime(Date.parse(visit.startsAt) - 26 * 3_600_000)
    useDemoStore.setState((state) => ({ appointments: state.appointments.filter((item) => item.id === visit.id) }))
    today(pratana)
    const hero = within(screen.getByRole('region', { name: summary.client.displayName }))
    expect(hero.getAllByRole('link').map((link) => link.textContent?.trim())).toEqual(['Full record', 'Begin arrival'])
  })

  it('says when the last visit ended once the day is over', () => {
    const { visit } = nextUp()
    useDemoStore.setState((state) => ({ appointments: state.appointments.filter((item) => item.id === visit.id) }))
    vi.setSystemTime(Date.parse(visit.startsAt) + 8 * 3_600_000)
    today(pratana)
    expect(screen.getByRole('heading', { name: /^1 visit today, the last until \d\d:\d\d$/ })).toBeInTheDocument()
  })

  it('keeps every health detail out of the hero, the day and the news when the client has not shared them', () => {
    const { summary } = nextUp()
    useDemoStore.getState().updateConsent(summary.client.id, 'healthData', false)
    today(pratana)
    const hero = screen.getByRole('region', { name: summary.client.displayName })
    expect(hero).toHaveTextContent('Health details are private')
    expect(hero).not.toHaveTextContent(/out of 10|“/)
    expect(hero).not.toHaveTextContent(summary.areaLabel ?? 'none')
    const block = within(screen.getByRole('group', { name: 'Today' })).getByRole('button', { name: new RegExp(summary.client.preferredName) })
    expect(block).not.toHaveTextContent(/out of 10/)
    expect(block).not.toHaveTextContent(summary.areaLabel ?? 'none')
    expect(screen.queryByText(new RegExp(`${summary.client.preferredName} felt`))).not.toBeInTheDocument()
  })

  it('shows what the client wrote for today at arrival, even when no score came with it', () => {
    const { visit, summary } = nextUp()
    act(() => void useDemoStore.getState().completeArrival({ appointmentId: visit.id, confirm: [], updates: [], note: 'Please go easy on my left side.' }))
    today(pratana)
    expect(screen.getByRole('region', { name: summary.client.displayName })).toHaveTextContent('Please go easy on my left side.')
  })

  it('looks first at what changed for the worse, and leaves a merely quiet client with their next visit', () => {
    today(wassana)
    const first = within(screen.getByRole('region', { name: /to look at first$/ }))
    const names = first.getAllByRole('link').map((link) => link.textContent ?? '')
    const elias = names.findIndex((name) => name.includes('Elias'))
    const then = first.getByRole('heading', { name: 'Then, by next visit' })
    expect(elias).toBeGreaterThan(0)
    expect(then.compareDocumentPosition(first.getAllByRole('link')[elias] as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(first.getByText(/^No entries for \d+ days, with a visit coming up$/)).toBeInTheDocument()
  })

  it('shows the next day with visits when today has none, and says so', () => {
    const { visit } = nextUp()
    useDemoStore.setState((state) => ({ appointments: state.appointments.filter((item) => item.therapistId !== pratana || dayKey(item.startsAt) !== dayKey(visit.startsAt)) }))
    today(pratana)
    expect(screen.getByRole('heading', { name: /^Nothing booked today, \d+ visits? (tomorrow|on )/ })).toBeInTheDocument()
  })

  it('shows an entry the client saves a moment later without waiting for the clock to tick', () => {
    const { summary } = nextUp()
    today(pratana)
    vi.setSystemTime(Date.now() + 20_000)
    act(() => {
      useDemoStore.getState().logObservation({
        clientId: summary.client.id,
        source: 'home',
        selections: [{ region: 'lower_back', side: 'centre', pain: 9 }],
        note: 'Sharp after lifting a box.',
      })
    })
    const hero = screen.getByRole('region', { name: summary.client.displayName })
    expect(hero).toHaveTextContent('to 9 out of 10')
    expect(hero).toHaveTextContent('Sharp after lifting a box.')
  })

  it('stays useful with nothing booked at all', () => {
    useDemoStore.setState((state) => ({ appointments: state.appointments.filter((item) => item.therapistId !== pratana) }))
    today(pratana)
    expect(screen.getByRole('heading', { name: 'A clear calendar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open calendar' })).toBeInTheDocument()
  })
})

describe('a session timer left running', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: weekLater })
    resetDemoStore(start)
  })
  afterEach(() => vi.useRealTimers())

  it('is the first thing its therapist reads on Today, with the way to put it right', () => {
    const id = leaveTimerRunning()
    today(pratana)
    const alert = screen.getByRole('link', { name: /Noa’s session timer was left running/ })
    expect(alert).toHaveTextContent(/running for 7\s+days/)
    expect(alert).toHaveAttribute('href', `/therapist/session/${id}`)
    // A session from last week is not what she is "in" now.
    expect(screen.queryByText('In session now')).not.toBeInTheDocument()
  })

  it('keeps asking for the real end time after Finish, instead of offering a week of extra care', () => {
    const id = leaveTimerRunning()
    useDemoStore.getState().finishSession(id, weekLater.toISOString())
    today(pratana)
    const alert = screen.getByRole('link', { name: /Noa’s session timer was left running/ })
    expect(alert).toHaveTextContent('Set when the session really ended')
    expect(alert).toHaveAttribute('href', `/therapist/session/${id}/finish`)
    expect(screen.queryByText(/Confirm extra care for Noa/)).not.toBeInTheDocument()
  })

  it('goes away once the end time is corrected, and an ordinary overrun never raises it', () => {
    const id = leaveTimerRunning()
    const store = useDemoStore.getState()
    store.finishSession(id, weekLater.toISOString())
    const view = today(pratana)
    act(() => useDemoStore.getState().correctSessionFinish(id, new Date(start.getTime() + 95 * 60_000).toISOString(), pratana))
    expect(screen.queryByRole('link', { name: /timer was left running/ })).not.toBeInTheDocument()
    expect(screen.getByText(/Confirm extra care for Noa/)).toBeInTheDocument()
    view.unmount()

    // Two hours over a 90-minute booking is a long session, not a forgotten timer.
    resetDemoStore(start)
    leaveTimerRunning()
    vi.setSystemTime(start.getTime() + 210 * 60_000)
    today(pratana)
    expect(screen.queryByRole('link', { name: /timer was left running/ })).not.toBeInTheDocument()
    expect(screen.getByText('In session now')).toBeInTheDocument()
    // Started without an arrival: the next step is the running table, not the arrival form.
    expect(screen.getByRole('link', { name: 'Return to Session Mode' })).toHaveAttribute('href', expect.stringContaining('/therapist/session/'))
    expect(screen.queryByRole('link', { name: 'Begin arrival' })).not.toBeInTheDocument()
  })

  it('is not shown on a colleague’s Today', () => {
    leaveTimerRunning()
    today(wassana)
    expect(screen.queryByRole('link', { name: /timer was left running/ })).not.toBeInTheDocument()
  })

  it('shows in the practice activity log for every therapist until it is corrected, without naming a client they cannot open', () => {
    const id = leaveTimerRunning()
    const own = activityLog(pratana)
    expect(own.log.getByText('Pratana Halstrick’s session timer was left running')).toBeInTheDocument()
    expect(own.log.getByText(/Noa Lindqvist/)).toHaveTextContent(/running for 7\s+days/)
    expect(own.log.getByText('Not corrected yet')).toBeInTheDocument()
    own.unmount()

    const colleague = activityLog(wassana)
    expect(colleague.log.getByText('Pratana Halstrick’s session timer was left running')).toBeInTheDocument()
    expect(colleague.log.queryByText(/Noa Lindqvist/)).not.toBeInTheDocument()
    expect(colleague.log.getByText(/A client/)).toBeInTheDocument()
    colleague.unmount()

    // Corrected: the open line gives way to the permanent record of the correction.
    useDemoStore.getState().finishSession(id, weekLater.toISOString())
    useDemoStore.getState().correctSessionFinish(id, new Date(start.getTime() + 95 * 60_000).toISOString(), pratana)
    const after = activityLog(wassana)
    expect(after.log.queryByText(/timer was left running/)).not.toBeInTheDocument()
    expect(after.log.getByText('Pratana Halstrick corrected a session’s end time')).toBeInTheDocument()
  })
})
