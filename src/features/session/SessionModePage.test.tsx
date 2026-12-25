import { act, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CLIENT_IDS, DEMO_THERAPIST_IDS } from '@/data/demo/fixtures'
import { bonusCreditId } from '@/domain/care'
import { useDemoStore } from '@/data/demo/store'
import { PRACTICE_TIME_ZONE } from '@/lib/formatting/time'
import { demoAuth, renderPage, resetDemoStore } from '@/test/renderWithDemo'
import { FinishSessionPage } from './FinishSessionPage'
import { SessionModePage } from './SessionModePage'

const pratana = DEMO_THERAPIST_IDS.amara
const start = new Date('2026-11-23T09:00:00.000Z')

function bookNinety() {
  return useDemoStore.getState().addAppointment({
    clientId: DEMO_CLIENT_IDS.mira,
    therapistId: pratana,
    startsAt: start.toISOString(),
    durationMinutes: 90,
    sessionType: 'Deep restorative massage',
    status: 'confirmed',
    intakeStatus: 'complete',
    room: 'Garden room',
  })
}

describe('Session Mode timing', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: start })
    resetDemoStore(start)
  })
  afterEach(() => vi.useRealTimers())

  it('counts down from 90:00, switches to extra care after zero, and survives a remount', async () => {
    const id = bookNinety()
    const view = renderPage(<SessionModePage />, {
      path: '/therapist/session/:appointmentId',
      url: `/therapist/session/${id}`,
      auth: demoAuth('therapist', pratana),
    })
    expect(screen.getByRole('timer')).toHaveTextContent('90:00')
    act(() => screen.getByRole('button', { name: /Start session/ }).click())
    act(() => {
      vi.setSystemTime(new Date(start.getTime() + 89 * 60_000 + 58_000))
      vi.advanceTimersByTime(1_100)
    })
    expect(screen.getByRole('timer')).toHaveTextContent('00:01')
    act(() => {
      vi.setSystemTime(new Date(start.getTime() + 90 * 60_000))
      vi.advanceTimersByTime(1_100)
    })
    expect(screen.getByText('Extra care')).toBeInTheDocument()
    expect(screen.getByRole('timer')).toHaveTextContent('+00:01')

    view.unmount()
    act(() => vi.setSystemTime(new Date(start.getTime() + 95 * 60_000)))
    renderPage(<SessionModePage />, {
      path: '/therapist/session/:appointmentId',
      url: `/therapist/session/${id}`,
      auth: demoAuth('therapist', pratana),
    })
    expect(screen.getByRole('timer')).toHaveTextContent('+05:00')
  })

  it('moves on to Finish when Start is used, so the keyboard keeps its place', async () => {
    vi.useRealTimers()
    renderPage(<SessionModePage />, { path: '/therapist/session/:appointmentId', url: `/therapist/session/${bookNinety()}`, auth: demoAuth('therapist', pratana) })
    const user = userEvent.setup()
    screen.getByRole('button', { name: 'Start session' }).focus()
    await user.keyboard('{Enter}')
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Finish' })).toHaveFocus())
  })

  it('keeps sessions of other therapists’ unassigned clients closed', () => {
    renderPage(<SessionModePage />, {
      path: '/therapist/session/:appointmentId',
      url: '/therapist/session/appointment-sage-later',
      auth: demoAuth('therapist', pratana),
    })
    expect(screen.getByText('This session isn’t available to you.')).toBeInTheDocument()
  })
})

describe('The body in Session Mode', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: start })
    localStorage.clear()
    resetDemoStore(start)
  })
  afterEach(() => vi.useRealTimers())

  const open = (id: string) =>
    renderPage(<SessionModePage />, { path: '/therapist/session/:appointmentId', url: `/therapist/session/${id}`, auth: demoAuth('therapist', pratana) })
  const record = (region: 'neck' | 'knee', pain: number) =>
    useDemoStore.getState().logObservation({ clientId: DEMO_CLIENT_IDS.jonas, source: 'home', selections: [{ region, side: region === 'neck' ? 'centre' : 'left', pain }], note: '' })
  const book = () => {
    useDemoStore.setState((state) => ({
      clients: state.clients.map((client) => (client.id === DEMO_CLIENT_IDS.jonas ? { ...client, consents: { ...client.consents, healthData: true } } : client)),
    }))
    const id = bookNinety()
    useDemoStore.setState((state) => ({
      appointments: state.appointments.map((item) => (item.id === id ? { ...item, clientId: DEMO_CLIENT_IDS.jonas } : item)),
    }))
    return id
  }

  it('opens on the side with the strongest point, and keeps the side the therapist turned to', () => {
    const id = book()
    act(() => void record('neck', 7))
    open(id)
    expect(screen.getByRole('button', { name: 'Face down. Flip to face up' })).toBeInTheDocument()
    act(() => screen.getByRole('button', { name: 'Face down. Flip to face up' }).click())
    act(() => void record('neck', 9))
    expect(screen.getByRole('button', { name: 'Face up. Flip to face down' })).toBeInTheDocument()
  })

  it('keeps recorded areas closed without consent, but shows what the client says at this arrival', () => {
    const id = book()
    act(() => void record('neck', 7))
    useDemoStore.setState((state) => ({
      clients: state.clients.map((client) => (client.id === DEMO_CLIENT_IDS.jonas ? { ...client, consents: { ...client.consents, healthData: false } } : client)),
    }))
    const view = open(id)
    expect(view.container).toHaveTextContent('has not agreed to share health details')
    expect(view.container).not.toHaveTextContent('Neck')
    act(() => void useDemoStore.getState().completeArrival({ appointmentId: id, confirm: [], updates: [{ region: 'knee', side: 'left', pain: 4 }] }))
    expect(view.container).toHaveTextContent(/left knee/i)
    expect(view.container).not.toHaveTextContent('Neck')
  })

  it('keeps a score confirmed at arrival, but not the words written at home, once health details are private', () => {
    const id = book()
    let observationId = ''
    act(() => {
      observationId = useDemoStore.getState().logObservation({ clientId: DEMO_CLIENT_IDS.jonas, source: 'home', selections: [{ region: 'neck', side: 'centre', pain: 7 }], note: 'Argued at home and slept badly.' })
      useDemoStore.getState().completeArrival({ appointmentId: id, confirm: [{ observationId, area: 'neck:centre' }], updates: [], note: 'Please avoid scented oil.' })
    })
    const view = open(id)
    expect(view.container).toHaveTextContent('Argued at home and slept badly.')
    expect(view.container).toHaveTextContent('Please avoid scented oil.')
    act(() => void useDemoStore.getState().updateConsent(DEMO_CLIENT_IDS.jonas, 'healthData', false))
    expect(view.container).toHaveTextContent('Neck')
    expect(view.container).not.toHaveTextContent('Argued at home and slept badly.')
    expect(view.container).toHaveTextContent('Please avoid scented oil.')
  })
})

describe('Resetting the session timer', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: start })
    resetDemoStore(start)
  })
  afterEach(() => vi.useRealTimers())

  const open = (id: string) =>
    renderPage(<SessionModePage />, {
      path: '/therapist/session/:appointmentId',
      url: `/therapist/session/${id}`,
      auth: demoAuth('therapist', pratana),
    })

  const click = (name: string) => act(() => screen.getByRole('button', { name }).click())
  const pass = (minutes: number) =>
    act(() => {
      // Lands exactly on the minute once the page's one-second tick has run.
      vi.setSystemTime(new Date(start.getTime() + minutes * 60_000 - 1_100))
      vi.advanceTimersByTime(1_100)
    })

  it('offers Reset only once the timer runs, asks first, and keeps going when the therapist backs out', () => {
    const id = bookNinety()
    open(id)
    expect(screen.queryByRole('button', { name: 'Reset timer' })).not.toBeInTheDocument()
    click('Start session')
    pass(12)

    click('Reset timer')
    const dialog = screen.getByRole('dialog', { name: 'Are you sure you want to reset the timer?' })
    expect(dialog).toHaveTextContent('recorded in the practice activity log')
    click('Keep going')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Remaining')).toBeInTheDocument()
    const state = useDemoStore.getState()
    expect(state.appointments.find((item) => item.id === id)?.session).toEqual({ startedAt: start.toISOString() })
    expect(state.auditEvents).toEqual([])
  })

  it('puts the clock back to the booked time and records who reset it, for which visit, and what was on the clock', () => {
    const id = bookNinety()
    open(id)
    click('Start session')
    pass(12)
    click('Reset timer')
    click('Yes, reset the timer')

    expect(screen.getByRole('timer')).toHaveTextContent('90:00')
    expect(screen.getByRole('button', { name: 'Start session' })).toBeInTheDocument()
    const state = useDemoStore.getState()
    expect(state.appointments.find((item) => item.id === id)?.session).toBeUndefined()
    expect(state.auditEvents).toEqual([
      {
        id: expect.any(String),
        at: new Date(start.getTime() + 12 * 60_000).toISOString(),
        actorId: pratana,
        action: 'session.timer_reset',
        appointmentId: id,
        startedAt: start.toISOString(),
        elapsedMinutes: 12,
      },
    ])
  })

  it('cannot reset a visit whose extra care is already confirmed, and never logs a reset that did not happen', () => {
    const id = bookNinety()
    const store = useDemoStore.getState()
    store.resetSession(id, pratana)
    expect(useDemoStore.getState().auditEvents).toEqual([])

    store.startSession(id, start.toISOString())
    store.finishSession(id, new Date(start.getTime() + 102 * 60_000).toISOString())
    store.confirmBonus(id, 12)
    store.resetSession(id, pratana)
    const after = useDemoStore.getState()
    expect(after.appointments.find((item) => item.id === id)?.session?.summary?.actualMinutes).toBe(102)
    expect(after.bonusCredits.some((credit) => credit.id === bonusCreditId(id))).toBe(true)
    expect(after.auditEvents).toEqual([])
  })

  it('keeps the activity log when the demo data is reset', () => {
    const id = bookNinety()
    const store = useDemoStore.getState()
    store.startSession(id, start.toISOString())
    store.resetSession(id, pratana)
    store.resetDemo()
    expect(useDemoStore.getState().auditEvents).toHaveLength(1)
  })
})

describe('Finish and Bonus Care', () => {
  beforeEach(() => resetDemoStore())

  it('shows 90 booked, 102 actual, 12 extra and credits Pratana exactly once', async () => {
    const user = userEvent.setup()
    const id = bookNinety()
    useDemoStore.getState().startSession(id, start.toISOString())
    useDemoStore.getState().finishSession(id, new Date(start.getTime() + 102 * 60_000).toISOString())
    renderPage(<FinishSessionPage />, {
      path: '/therapist/session/:appointmentId/finish',
      url: `/therapist/session/${id}/finish`,
      auth: demoAuth('therapist', pratana),
    })
    const times = screen.getByRole('region', { name: 'Session time' })
    expect(times).toHaveTextContent('Booked90minutes')
    expect(times).toHaveTextContent('Actual102minutes')
    expect(times).toHaveTextContent('Extra12minutes')
    const confirm = screen.getByRole('button', { name: /Confirm 12/ })
    await user.click(confirm)
    useDemoStore.getState().confirmBonus(id, 12)
    const credits = useDemoStore.getState().bonusCredits.filter((credit) => credit.id === bonusCreditId(id))
    expect(credits).toHaveLength(1)
    expect(credits[0]?.minutes).toBe(12)
    expect(screen.getByText(/bringing her total to 47/)).toBeInTheDocument()
  })

  describe('a timer nobody stopped', () => {
    // Started Mon 23 Nov 09:00 UTC, left on, and stopped a week later.
    const weekLater = new Date(start.getTime() + 7 * 24 * 60 * 60_000)
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'], now: weekLater })
      resetDemoStore(start)
    })
    afterEach(() => vi.useRealTimers())

    const finishLate = () => {
      const id = bookNinety()
      useDemoStore.getState().startSession(id, start.toISOString())
      useDemoStore.getState().finishSession(id, weekLater.toISOString())
      renderPage(<FinishSessionPage />, {
        path: '/therapist/session/:appointmentId/finish',
        url: `/therapist/session/${id}/finish`,
        auth: demoAuth('therapist', pratana),
      })
      return id
    }
    const endsAt = (minutesAfterStart: number) =>
      new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: PRACTICE_TIME_ZONE }).format(
        new Date(start.getTime() + minutesAfterStart * 60_000),
      )
    const setEnd = (time: string) => {
      fireEvent.change(screen.getByLabelText('Session ended at'), { target: { value: time } })
      act(() => screen.getByRole('button', { name: 'Set end time' }).click())
    }

    it('offers no extra care and no client preview until the real end time is set, starting from the booked end', () => {
      const id = finishLate()
      const warning = screen.getByRole('region', { name: 'This timer was left running' })
      expect(warning).toHaveTextContent(/It ran for 7\s+days/)
      expect(screen.queryByRole('button', { name: /^Confirm \d/ })).not.toBeInTheDocument()
      expect(screen.queryByText(/will see/)).not.toBeInTheDocument()
      expect(screen.getByLabelText('Session ended at')).toHaveValue(endsAt(90))
      // Even a direct confirmation is refused: none of a forgotten timer reaches the client.
      act(() => useDemoStore.getState().confirmBonus(id, 240))
      expect(useDemoStore.getState().bonusCredits.some((credit) => credit.id === bonusCreditId(id))).toBe(false)
    })

    it('corrects the session to when it really ended, credits only that extra time, and records the correction', () => {
      const id = finishLate()
      setEnd(endsAt(102))
      const times = screen.getByRole('region', { name: 'Session time' })
      expect(times).toHaveTextContent('Actual102minutes')
      expect(times).toHaveTextContent('Extra12minutes')
      expect(screen.queryByRole('region', { name: 'This timer was left running' })).not.toBeInTheDocument()
      act(() => screen.getByRole('button', { name: /Confirm 12/ }).click())

      const state = useDemoStore.getState()
      expect(state.bonusCredits.find((credit) => credit.id === bonusCreditId(id))?.minutes).toBe(12)
      expect(state.auditEvents).toEqual([
        {
          id: expect.any(String),
          at: weekLater.toISOString(),
          actorId: pratana,
          action: 'session.finish_corrected',
          appointmentId: id,
          recordedMinutes: 7 * 24 * 60,
          correctedMinutes: 102,
        },
      ])
    })

    it('refuses an end time that is still implausibly long, and says why', () => {
      const id = finishLate()
      // The same clock time as the start means a full day later.
      setEnd(endsAt(0))
      expect(screen.getByRole('alert')).toHaveTextContent('A session can run at most 4 hours past its booking.')
      expect(useDemoStore.getState().appointments.find((item) => item.id === id)?.session?.summary?.actualMinutes).toBe(7 * 24 * 60)
      expect(useDemoStore.getState().auditEvents).toEqual([])
    })
  })

  it('records a forward bend without asking for a side', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    const id = 'appointment-noa-v8'
    renderPage(<FinishSessionPage />, {
      path: '/therapist/session/:appointmentId/finish',
      url: `/therapist/session/${id}/finish`,
      auth: demoAuth('therapist', pratana),
    })
    expect(screen.getByRole('group', { name: 'Side measured' })).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Movement' }), 'Forward bend')
    expect(screen.queryByRole('group', { name: 'Side measured' })).not.toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Degrees' }), '57')
    await user.click(screen.getByRole('button', { name: /^Save/ }))
    expect(useDemoStore.getState().rom.at(-1)).toMatchObject({ appointmentId: id, movement: 'trunk_flexion', side: 'centre', degrees: 57 })
  })

  it('lets a timer stopped a little late be corrected before confirming, without the left-running warning', () => {
    const id = bookNinety()
    useDemoStore.getState().startSession(id, start.toISOString())
    useDemoStore.getState().finishSession(id, new Date(start.getTime() + 130 * 60_000).toISOString())
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(start.getTime() + 131 * 60_000) })
    renderPage(<FinishSessionPage />, {
      path: '/therapist/session/:appointmentId/finish',
      url: `/therapist/session/${id}/finish`,
      auth: demoAuth('therapist', pratana),
    })
    expect(screen.queryByRole('region', { name: 'This timer was left running' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Confirm 40/ })).toBeInTheDocument()
    const end = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: PRACTICE_TIME_ZONE }).format(
      new Date(start.getTime() + 95 * 60_000),
    )
    fireEvent.change(screen.getByLabelText('Session ended at'), { target: { value: end } })
    act(() => screen.getByRole('button', { name: 'Set end time' }).click())
    expect(screen.getByRole('region', { name: 'Session time' })).toHaveTextContent('Actual95minutes')
    expect(screen.getByRole('button', { name: /Confirm 5/ })).toBeInTheDocument()
    expect(useDemoStore.getState().auditEvents).toHaveLength(1)
    vi.useRealTimers()
  })
})
