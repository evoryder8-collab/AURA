import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CLIENT_IDS, DEMO_THERAPIST_IDS } from '@/data/demo/fixtures'
import { useDemoStore } from '@/data/demo/store'
import { responseLabel } from '@/features/follow-up/responses'
import { renderAs, seedDemo, TEST_NOW } from './testing'
import { VisitsPage } from './VisitsPage'

const mira = { clientId: DEMO_CLIENT_IDS.mira }
const show = () => renderAs(mira, '/client/visits', <VisitsPage />)
const statusOf = (id: string) => useDemoStore.getState().appointments.find((item) => item.id === id)?.status

describe('Visits', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(TEST_NOW)
    seedDemo()
  })
  afterEach(() => vi.useRealTimers())

  it('leads with the next visit, its therapist and time, and only shows this client’s visits', () => {
    show()
    const hero = screen.getByRole('region', { name: 'Your next visit' })
    expect(within(hero).getByRole('heading', { name: 'Tomorrow at 10:00' })).toBeInTheDocument()
    expect(within(hero).getByText('Wassana Schlaepfer')).toBeInTheDocument()
    expect(within(hero).getByText(/60 minutes/)).toBeInTheDocument()
    expect(within(hero).queryByRole('link', { name: 'Check in' })).not.toBeInTheDocument()
    // Sage's and Noa's visits belong to other clients.
    expect(screen.queryByText(/Focused session/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Book a visit' })).toHaveAttribute('href', '/client/visits/book')
  })

  it('offers check-in on the day of the visit', () => {
    const today = new Date(TEST_NOW)
    today.setHours(17)
    useDemoStore.getState().updateAppointment('appointment-mira-tomorrow', { startsAt: today.toISOString() })
    show()
    expect(screen.getByRole('link', { name: 'Check in' })).toHaveAttribute(
      'href',
      '/client/arrival/appointment-mira-tomorrow',
    )
  })

  it('needs a confirmation before a visit is cancelled', async () => {
    const user = userEvent.setup()
    show()
    await user.click(screen.getByRole('button', { name: 'Cancel visit' }))
    const dialog = screen.getByRole('dialog', { name: 'Cancel this visit?' })
    expect(statusOf('appointment-mira-tomorrow')).toBe('confirmed')

    await user.click(within(dialog).getByRole('button', { name: 'Keep visit' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(statusOf('appointment-mira-tomorrow')).toBe('confirmed')

    await user.click(screen.getByRole('button', { name: 'Cancel visit' }))
    await user.click(screen.getByRole('button', { name: 'Yes, cancel it' }))
    expect(statusOf('appointment-mira-tomorrow')).toBe('cancelled')
    expect(screen.getByRole('status')).toHaveTextContent(/is cancelled/)
    expect(screen.getByRole('heading', { name: 'Nothing booked yet' })).toBeInTheDocument()
  })

  it('shows how long a visit was and how the day after felt, and extra care straight from the Bonus Care ledger', () => {
    // The ledger is the only source: a credit that differs from the raw overrun must win.
    useDemoStore.setState((state) => ({
      bonusCredits: state.bonusCredits.map((credit) =>
        credit.appointmentId === 'appointment-mira-v6' ? { ...credit, minutes: 3 } : credit,
      ),
    }))
    show()
    const past = screen.getByRole('region', { name: 'Past visits' })
    const rows = within(past).getAllByRole('listitem')
    expect(rows).toHaveLength(6)
    const latest = rows[0]!
    expect(latest).toHaveTextContent('65 minutes with Pratana')
    expect(latest).toHaveTextContent('3 minutes extra care')
    expect(latest).toHaveTextContent('+3 min')
    expect(latest).not.toHaveTextContent('+5 min')
    const answer = useDemoStore.getState().followUps.find((item) => item.appointmentId === 'appointment-mira-v6')
    if (!answer) throw new Error('no follow-up')
    expect(latest).toHaveTextContent(responseLabel(answer.response))
  })

  it('keeps a visit that passed without a session under Past visits, marked as not recorded', () => {
    vi.setSystemTime(new Date(TEST_NOW.getTime() + 2 * 86_400_000))
    show()
    const past = screen.getByRole('region', { name: 'Past visits' })
    const missed = within(past).getAllByRole('listitem')[0]!
    expect(missed).toHaveTextContent('Booked 60 minutes with Wassana, not recorded')
    expect(screen.getByRole('heading', { name: 'Nothing booked yet' })).toBeInTheDocument()
  })

  it('lists a finished visit under Past visits before the therapist confirms extra care', () => {
    const store = useDemoStore.getState()
    const start = Date.parse(store.appointments.find((item) => item.id === 'appointment-mira-tomorrow')!.startsAt)
    store.startSession('appointment-mira-tomorrow', new Date(start).toISOString())
    store.finishSession('appointment-mira-tomorrow', new Date(start + 60 * 60_000).toISOString())
    vi.setSystemTime(start + 90 * 60_000)
    show()
    const latest = () => within(screen.getByRole('region', { name: 'Past visits' })).getAllByRole('listitem')[0]!
    expect(within(latest()).getByRole('link', { name: /how are you feeling since/i })).toHaveAttribute(
      'href',
      '/client/follow-up/appointment-mira-tomorrow',
    )
    // The length waits for the therapist's review: a timer may have been stopped late or left running.
    expect(latest()).toHaveTextContent('Booked 60 minutes with Wassana')
    act(() => store.confirmBonus('appointment-mira-tomorrow', 0))
    expect(latest()).toHaveTextContent('60 minutes with Wassana')
    expect(latest()).not.toHaveTextContent('Booked')
  })

  it('never shows the client the length of a timer left running, and shows the corrected length once reviewed', () => {
    const store = useDemoStore.getState()
    const id = 'appointment-mira-tomorrow'
    const start = Date.parse(store.appointments.find((item) => item.id === id)!.startsAt)
    store.startSession(id, new Date(start).toISOString())
    // The tablet stayed on for a week before anyone pressed Finish.
    const weekLater = start + 7 * 24 * 60 * 60_000
    vi.setSystemTime(weekLater)
    store.finishSession(id, new Date(weekLater).toISOString())
    show()
    const row = () => within(screen.getByRole('region', { name: 'Past visits' })).getAllByRole('listitem')[0]!
    expect(screen.getByRole('region', { name: 'Past visits' })).not.toHaveTextContent('10080')

    // Extra care cannot be confirmed from a timer left running.
    act(() => store.confirmBonus(id, 240))
    expect(useDemoStore.getState().bonusCredits.some((credit) => credit.appointmentId === id)).toBe(false)

    act(() => store.correctSessionFinish(id, new Date(start + 65 * 60_000).toISOString(), DEMO_THERAPIST_IDS.sora))
    act(() => store.confirmBonus(id, 5))
    expect(row()).toHaveTextContent('65 minutes with Wassana')
    expect(useDemoStore.getState().bonusCredits.find((credit) => credit.appointmentId === id)?.minutes).toBe(5)
    expect(useDemoStore.getState().auditEvents).toEqual([
      expect.objectContaining({ action: 'session.finish_corrected', actorId: DEMO_THERAPIST_IDS.sora, appointmentId: id, recordedMinutes: 10080, correctedMinutes: 65 }),
    ])
  })

  it('asks how the client feels only for recent visits without a follow-up', () => {
    const twoDaysAgo = new Date(TEST_NOW)
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2)
    useDemoStore.setState((state) => ({
      followUps: state.followUps.filter((item) => item.appointmentId !== 'appointment-mira-v6'),
      appointments: state.appointments.map((item) =>
        item.id === 'appointment-mira-v6' ? { ...item, startsAt: twoDaysAgo.toISOString() } : item,
      ),
    }))
    show()
    const links = screen.getAllByRole('link', { name: /how are you feeling since/i })
    expect(links).toHaveLength(1)
    expect(links[0]).toHaveAttribute('href', '/client/follow-up/appointment-mira-v6')
  })
})
