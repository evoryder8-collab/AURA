import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CLIENT_IDS, DEMO_THERAPIST_IDS } from '@/data/demo/fixtures'
import { useDemoStore } from '@/data/demo/store'
import { seedDemo, TEST_NOW } from '@/features/visits/testing'
import { demoAuth, renderPage } from '@/test/renderWithDemo'
import { ClientProfilePage } from './ClientProfilePage'

const open = (clientId: string, therapistId: string = DEMO_THERAPIST_IDS.amara) =>
  renderPage(<ClientProfilePage />, { path: '/therapist/clients/:clientId', url: `/therapist/clients/${clientId}`, auth: demoAuth('therapist', therapistId) })

describe('ClientProfilePage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(TEST_NOW)
    seedDemo()
  })
  afterEach(() => vi.useRealTimers())

  it('shows a note the client left at arrival or the next day even when no score came with it', async () => {
    const visit = useDemoStore
      .getState()
      .appointments.find((item) => item.clientId === DEMO_CLIENT_IDS.mira && item.status === 'completed' && item.therapistId === DEMO_THERAPIST_IDS.sora)!
    useDemoStore.setState((state) => ({
      appointments: state.appointments.map((item) =>
        item.id === visit.id ? { ...item, arrival: { completedAt: visit.startsAt, note: 'Left knee clicks on the stairs' } } : item,
      ),
      followUps: [
        ...state.followUps.filter((item) => item.appointmentId !== visit.id),
        { id: 'follow-note-only', appointmentId: visit.id, clientId: visit.clientId, respondedAt: visit.startsAt, response: 1, note: 'Slept better than usual' },
      ],
    }))
    const user = userEvent.setup()
    open(DEMO_CLIENT_IDS.mira, DEMO_THERAPIST_IDS.sora)
    await user.click(screen.getByRole('button', { name: 'History' }))
    expect(screen.getByText('Left knee clicks on the stairs')).toBeInTheDocument()
    expect(screen.getByText('Slept better than usual')).toBeInTheDocument()
  })

  it('quotes the client once and draws the curve once', () => {
    const latest = [...useDemoStore.getState().observations]
      .filter((entry) => entry.clientId === DEMO_CLIENT_IDS.mira && entry.note)
      .sort((a, b) => b.observedAt.localeCompare(a.observedAt))[0]
    expect(latest?.source).toBe('follow_up')
    open(DEMO_CLIENT_IDS.mira)
    expect(document.body.textContent?.split(latest?.note ?? '')).toHaveLength(2)
    expect(document.querySelector('.spark')).toBeNull()
    expect(screen.getByRole('heading', { name: /entries and \d+ visits since/ })).toBeInTheDocument()
  })

  it('shows nothing the client recorded once they stop sharing health details, and still shows the visit', async () => {
    const noa = DEMO_CLIENT_IDS.noa
    const quotes = useDemoStore.getState().observations.flatMap((entry) => (entry.clientId === noa && entry.note ? [entry.note] : []))
    const goal = useDemoStore.getState().goals.find((item) => item.clientId === noa)!
    expect(quotes.length).toBeGreaterThan(0)
    useDemoStore.setState((state) => ({
      clients: state.clients.map((client) => (client.id === noa ? { ...client, consents: { ...client.consents, healthData: false } } : client)),
    }))
    const user = userEvent.setup()
    open(noa)
    expect(screen.getByRole('link', { name: 'Begin arrival' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Prepare report for a doctor' })).toBeNull()
    for (const tab of ['Overview', 'History', 'Progress']) {
      await user.click(screen.getByRole('button', { name: tab }))
      const page = document.body.textContent ?? ''
      expect(page).not.toMatch(/out of 10|\d to \d/)
      expect(page).not.toContain(goal.wording)
      for (const quote of quotes) expect(page).not.toContain(quote)
    }
  })

  it('offers a report for a doctor only while the client allows them', () => {
    const view = open(DEMO_CLIENT_IDS.noa)
    expect(screen.getByRole('link', { name: 'Prepare report for a doctor' })).toBeInTheDocument()
    act(() => void useDemoStore.getState().updateConsent(DEMO_CLIENT_IDS.noa, 'handoff', false))
    expect(screen.queryByRole('link', { name: 'Prepare report for a doctor' })).toBeNull()
    expect(view.container).toHaveTextContent('out of 10')
  })

  it('says how far back it looked when a client with past visits has recorded nothing lately', () => {
    const elias = DEMO_CLIENT_IDS.elias
    useDemoStore.setState((state) => ({
      observations: state.observations.filter((item) => item.clientId !== elias),
      confirmations: state.confirmations.filter((item) => item.clientId !== elias),
    }))
    open(elias, DEMO_THERAPIST_IDS.sora)
    expect(document.body).toHaveTextContent('Elias has not marked anything in the last 90 days.')
  })

  it('gives a goal score that moved by one point no colour of its own', () => {
    const goal = useDemoStore.getState().goals.find((item) => item.clientId === DEMO_CLIENT_IDS.noa)!
    const score = (id: string, value: number, day: number) => {
      const at = new Date(TEST_NOW.getTime() - day * 86_400_000).toISOString()
      return { ...useDemoStore.getState().goalScores[0]!, id, goalId: goal.id, clientId: goal.clientId, score: value, recordedAt: at }
    }
    useDemoStore.setState({ goalScores: [score('before', 4, 9), score('after', 5, 2)] })
    open(DEMO_CLIENT_IDS.noa)
    const row = screen.getByText(goal.wording).closest('li')
    expect(row).toHaveTextContent('4 to 5')
    expect(row).toHaveAttribute('data-direction', 'same')
  })

  it('offers the step that comes next: arrival first, then the table, and nothing on a colleague’s visit', () => {
    const visit = useDemoStore.getState().appointments.find((item) => item.id === 'appointment-noa-today')!
    const first = open(visit.clientId)
    expect(screen.getByRole('link', { name: 'Begin arrival' })).toHaveAttribute('href', `/therapist/arrival/${visit.id}`)
    first.unmount()

    useDemoStore.getState().completeArrival({ appointmentId: visit.id, confirm: [], updates: [] })
    const second = open(visit.clientId)
    expect(screen.getByRole('link', { name: 'Open Session Mode' })).toHaveAttribute('href', `/therapist/session/${visit.id}`)
    second.unmount()

    useDemoStore.setState((state) => ({
      appointments: state.appointments.map((item) => (item.id === visit.id ? { ...item, therapistId: DEMO_THERAPIST_IDS.sora } : item)),
    }))
    open(visit.clientId)
    expect(screen.getByText(/with Wassana/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /arrival|Session Mode/ })).not.toBeInTheDocument()
  })

  it('saves which body to draw, and changes nothing else about the client', async () => {
    const before = useDemoStore.getState().clients.find((client) => client.id === DEMO_CLIENT_IDS.noa)!
    const other = before.figure === 'female' ? 'male' : 'female'
    const user = userEvent.setup()
    open(before.id)
    await user.click(within(screen.getByRole('group', { name: 'Body shown' })).getByRole('button', { name: other === 'male' ? 'Male' : 'Female' }))
    expect(useDemoStore.getState().clients.find((client) => client.id === before.id)).toEqual({ ...before, figure: other })
  })
})
