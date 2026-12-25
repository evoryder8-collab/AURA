import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { createDemoState } from '@/data/demo/fixtures'
import { practiceOverview } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { AuthContext, type AuthState } from '@/features/auth/auth-context'
import { ClientsPage } from './ClientsPage'

function authFor(therapistId: string): AuthState {
  return {
    loading: false,
    role: 'therapist',
    user: null,
    demoClientId: null,
    demoTherapistId: therapistId,
    mfaChallengeRequired: false,
    error: null,
    signIn: async () => false,
    verifyMfa: async () => false,
    signInWithMagicLink: async () => false,
    enterDemo: () => undefined,
    signOut: async () => undefined,
  }
}

function renderClients(therapistId = 'demo-therapist-amara') {
  return render(
    <AuthContext.Provider value={authFor(therapistId)}>
      <MemoryRouter>
        <ClientsPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const rowFor = (name: RegExp) => screen.getByRole('link', { name })

const assignedTo = (therapistId: string) => useDemoStore.getState().therapists.find((item) => item.id === therapistId)?.assignedClientIds ?? []

describe('ClientsPage', () => {
  beforeEach(() => useDemoStore.setState({ ...createDemoState(), hydrated: true }))

  it('lists only the clients assigned to the signed-in therapist', () => {
    renderClients()
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href')).sort()).toEqual(assignedTo('demo-therapist-amara').map((id) => `/therapist/clients/${id}`).sort())
    expect(rowFor(/mira ellison/i)).toHaveAttribute('href', '/therapist/clients/demo-client-mira')
    expect(rowFor(/noa lindqvist/i)).toHaveAttribute('href', '/therapist/clients/demo-client-noa')
    expect(screen.queryByText(/sage okafor/i)).not.toBeInTheDocument()
  })

  it('shows why a client deserves a look, then and now, and the next visit with any therapist', () => {
    renderClients()
    const mira = rowFor(/mira ellison/i)
    // Mira's next visit is with Wassana, not the signed-in therapist.
    expect(mira).toHaveTextContent(/tomorrow \d\d:\d\d with wassana/i)
    expect(mira).toHaveTextContent(/left shoulder recorded at 5 or higher at each of the last \d visits. consider review./i)
    expect(within(screen.getByRole('region', { name: 'Look at these first' })).getByRole('link', { name: /mira ellison/i })).toBe(mira)

    const noa = rowFor(/noa lindqvist/i)
    expect(noa).toHaveTextContent(/with you/i)
    expect(noa).toHaveTextContent(/lower back, last entry (today|yesterday)/i)
    expect(noa).toHaveTextContent('From 7 to 2 out of 10, 5 points lower')
    expect(within(screen.getByRole('region', { name: 'Everyone else, by next visit' })).getByRole('link', { name: /noa lindqvist/i })).toBe(noa)
  })

  it('says how the practice is doing in one sentence, and counts nobody it cannot compare', () => {
    renderClients()
    const { counts } = practiceOverview(useDemoStore.getState(), 'demo-therapist-amara', Date.now())
    const compared = counts.better + counts.same + counts.higher
    const answer = `${counts.better} of ${compared} are 2 or more points lower`
    expect(screen.getByRole('heading', { name: answer })).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`${counts.noComparison} without a comparison yet`))).toBeInTheDocument()
    expect(screen.getByRole('img', { name: new RegExp(`^${answer}, ${counts.same} within 1 point, ${counts.higher} higher by 2 or more`) })).toBeInTheDocument()
  })

  it('on a phone puts whoever needs a look first above the chart of everyone', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) => ({ matches: query === '(max-width: 759px)', addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList,
    )
    renderClients()
    vi.mocked(window.matchMedia).mockRestore()
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      expect.stringMatching(/are 2 or more points lower$/),
      'Look at these first',
      'Everyone, first entry to latest',
      'Everyone else, by next visit',
    ])
    expect(within(screen.getByRole('region', { name: 'Everyone, first entry to latest' })).getByRole('img', { name: /more points lower/ })).toBeInTheDocument()
  })

  it('says so when a first visit is still to come and nothing is recorded', () => {
    renderClients()
    expect(rowFor(/jonas winterfeld/i)).toHaveTextContent('First visit, nothing recorded yet')
    expect(rowFor(/jonas winterfeld/i)).not.toHaveTextContent('out of 10')
  })

  it('hides health updates when the client has not shared health details', () => {
    useDemoStore.getState().updateConsent('demo-client-noa', 'healthData', false)
    renderClients()
    const noa = rowFor(/noa lindqvist/i)
    expect(noa).toHaveTextContent(/health details are not shared/i)
    expect(noa).not.toHaveTextContent(/out of 10|lower back/i)
    expect(within(noa).queryByRole('img', { name: /out of 10/ })).not.toBeInTheDocument()
  })

  it('filters by name and says when nothing matches', async () => {
    const user = userEvent.setup()
    renderClients()
    const search = screen.getByRole('searchbox', { name: /search your clients/i })

    await user.type(search, 'noa')
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getByText(`1 of ${assignedTo('demo-therapist-amara').length} clients match.`)).toBeInTheDocument()

    await user.clear(search)
    await user.type(search, 'sage')
    expect(screen.queryAllByRole('link')).toHaveLength(0)
    expect(screen.getByText(/no client matches/i)).toBeInTheDocument()
  })

  it('scopes a different therapist to their own assignments', () => {
    renderClients('demo-therapist-sora')
    expect(screen.getAllByRole('link')).toHaveLength(assignedTo('demo-therapist-sora').length)
    expect(rowFor(/sage okafor/i)).toHaveAttribute('href', '/therapist/clients/demo-client-sage')
    // Noa sees Pratana only.
    expect(screen.queryByText(/noa lindqvist/i)).not.toBeInTheDocument()
  })
})
