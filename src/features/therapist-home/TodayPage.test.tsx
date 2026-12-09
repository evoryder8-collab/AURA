import { act, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CLIENT_IDS, DEMO_THERAPIST_IDS } from '@/data/demo/fixtures'
import { useDemoStore } from '@/data/demo/store'
import { AuthContext } from '@/features/auth/auth-context'
import { SettingsPage } from '@/features/settings/SettingsPages'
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
