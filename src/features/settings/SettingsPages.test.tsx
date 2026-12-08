import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { DEMO_CLIENT_IDS, DEMO_THERAPIST_IDS } from '@/data/demo/fixtures'
import { useDemoStore } from '@/data/demo/store'
import { AuthContext, type AuthState } from '@/features/auth/auth-context'
import { resetDemoStore } from '@/test/renderWithDemo'
import { PRACTICE_TIME_ZONE } from '@/lib/formatting/time'
import { SettingsPage } from './SettingsPages'

const auth: AuthState = {
  loading: false,
  role: 'therapist',
  user: null,
  demoClientId: null,
  demoTherapistId: 'demo-therapist-amara',
  mfaChallengeRequired: false,
  error: null,
  signIn: async () => false,
  verifyMfa: async () => false,
  signInWithMagicLink: async () => false,
  enterDemo: () => undefined,
  signOut: vi.fn(async () => undefined),
}

describe('SettingsPage (demo)', () => {
  it('shows real device preferences and no connected-only controls', async () => {
    const user = userEvent.setup()
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter>
          <SettingsPage role="therapist" />
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    expect(screen.getByText(/animations are on/i)).toBeInTheDocument()
    expect(screen.getByText(PRACTICE_TIME_ZONE.replaceAll('_', ' '))).toBeInTheDocument()
    expect(screen.getByText(/stored in this browser only/i)).toBeInTheDocument()
    expect(screen.queryByText(/two-step sign-in/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /reset demo data/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^sign out$/i }))
    expect(auth.signOut).toHaveBeenCalled()
  })

  it('lists each session timer reset with who did it, and names the client only to a therapist who may open their record', () => {
    resetDemoStore(new Date('2026-11-23T08:00:00.000Z'))
    // Sage is Wassana's client only; Wassana resets a timer on Sage's visit.
    const visit = useDemoStore.getState().appointments.find((item) => item.clientId === DEMO_CLIENT_IDS.sage && item.status === 'confirmed')!
    useDemoStore.getState().startSession(visit.id, '2026-11-23T08:00:00.000Z')
    useDemoStore.getState().resetSession(visit.id, DEMO_THERAPIST_IDS.sora)
    const show = (therapistId: string) =>
      render(
        <AuthContext.Provider value={{ ...auth, demoTherapistId: therapistId }}>
          <MemoryRouter>
            <SettingsPage role="therapist" />
          </MemoryRouter>
        </AuthContext.Provider>,
      )

    const own = show(DEMO_THERAPIST_IDS.sora)
    const mine = within(screen.getByRole('region', { name: 'Activity log' }))
    expect(mine.getByText('Wassana Schlaepfer reset a session timer')).toBeInTheDocument()
    expect(mine.getByText(/Sage Okafor/)).toBeInTheDocument()
    own.unmount()

    show(DEMO_THERAPIST_IDS.amara)
    const colleague = within(screen.getByRole('region', { name: 'Activity log' }))
    expect(colleague.getByText('Wassana Schlaepfer reset a session timer')).toBeInTheDocument()
    expect(colleague.queryByText(/Sage Okafor/)).not.toBeInTheDocument()
    expect(colleague.getByText(/A client/)).toBeInTheDocument()
  })

  it('says so when no timer has been reset, and shows clients no activity log', () => {
    resetDemoStore()
    const { unmount } = render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter>
          <SettingsPage role="therapist" />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    expect(within(screen.getByRole('region', { name: 'Activity log' })).getByText('No session timer has been reset or corrected.')).toBeInTheDocument()
    unmount()
    render(
      <AuthContext.Provider value={{ ...auth, role: 'client', demoClientId: DEMO_CLIENT_IDS.mira, demoTherapistId: null }}>
        <MemoryRouter>
          <SettingsPage role="client" />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    expect(screen.queryByRole('region', { name: 'Activity log' })).not.toBeInTheDocument()
  })
})
