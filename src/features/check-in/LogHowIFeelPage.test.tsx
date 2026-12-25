import { act, render, screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CLIENT_IDS } from '@/data/demo/fixtures'
import { useDemoStore } from '@/data/demo/store'
import { AuthContext } from '@/features/auth/auth-context'
import { demoAuth, renderPage, resetDemoStore } from '@/test/renderWithDemo'
import { LogHowIFeelPage } from './LogHowIFeelPage'

const mira = DEMO_CLIENT_IDS.mira
const store = () => useDemoStore.getState()
const { logObservation } = store()

const open = () => renderPage(<LogHowIFeelPage />, { path: '/client/log', url: '/client/log', auth: demoAuth('client', mira) })
const fromList = async (user: UserEvent, region: string) => {
  await user.click(screen.getByRole('button', { name: 'Choose from a list' }))
  await user.click(screen.getByRole('button', { name: region }))
}
const card = (name: string) => screen.getByRole('heading', { name }).closest('article') as HTMLElement
const score = async (user: UserEvent, area: string, digit: string) => {
  screen.getByRole('slider', { name: `Pain in ${area}, 0 to 10` }).focus()
  await user.keyboard(digit)
}

describe('Log how I feel', () => {
  beforeEach(() => {
    sessionStorage.clear()
    resetDemoStore()
  })
  afterEach(() => useDemoStore.setState({ logObservation }))

  it('records a left shoulder 7/10 with a note, dated now, from the list without the figure', async () => {
    const user = userEvent.setup()
    open()
    await fromList(user, 'Shoulder')
    await score(user, 'Left shoulder', '7')
    await user.click(screen.getByRole('button', { name: 'Add a note or time' }))
    await user.type(screen.getByLabelText(/Anything to add/), 'Turning to look behind the car still hurts.')
    const before = store().observations.length
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('status')).toHaveTextContent('Saved to your record')
    expect(screen.getByRole('status')).toHaveTextContent('Wassana will see this before your visit tomorrow at 10:00.')
    expect(within(screen.getByRole('status')).getByRole('img', { name: /Left shoulder pain: from \d+ to 7 out of 10/ })).toBeInTheDocument()
    const observations = store().observations
    expect(observations).toHaveLength(before + 1)
    expect(observations.at(-1)).toMatchObject({
      clientId: mira,
      source: 'home',
      entries: [{ region: 'shoulder', side: 'left', pain: 7 }],
      note: 'Turning to look behind the car still hurts.',
    })
  })

  it('takes the score handed over from Home once, so a reload keeps what was changed since', async () => {
    const handedOver = vi.fn()
    const Handed = () => {
      handedOver(useLocation().state)
      return <LogHowIFeelPage />
    }
    const { unmount } = render(
      <AuthContext.Provider value={demoAuth('client', mira)}>
        <MemoryRouter initialEntries={[{ pathname: '/client/log', state: { from: '/client/home', preset: ['shoulder:left'], pain: 6 } }]}>
          <Handed />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    const user = userEvent.setup()
    expect(screen.getByRole('slider', { name: 'Pain in Left shoulder, 0 to 10' })).toHaveValue('6')
    await score(user, 'Left shoulder', '3')
    expect(handedOver).toHaveBeenLastCalledWith({ from: '/client/home' })
    unmount()
    open()
    expect(screen.getByRole('slider', { name: 'Pain in Left shoulder, 0 to 10' })).toHaveValue('3')
  })

  it('makes zero a one-tap answer for a previously painful area', async () => {
    const user = userEvent.setup()
    open()
    await user.click(within(screen.getByRole('region', { name: 'Recently recorded' })).getAllByRole('button')[0] as HTMLElement)
    await user.click(screen.getByRole('button', { name: 'Feels fine now' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(store().observations.at(-1)?.entries[0]?.pain).toBe(0)
  })

  it('offers Save once there is something to save, and explains what is missing', async () => {
    const user = userEvent.setup()
    open()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    await fromList(user, 'Calf')
    const before = store().observations.length
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a score for Left calf')
    expect(store().observations).toHaveLength(before)
  })

  it('goes on with the slider for the keyboard once a place is chosen', async () => {
    const user = userEvent.setup()
    open()
    screen.getByRole('button', { name: 'Choose from a list' }).focus()
    await user.keyboard('{Enter}')
    screen.getByRole('button', { name: 'Knee' }).focus()
    await user.keyboard('{Enter}')
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(screen.getByRole('slider', { name: 'Pain in Left knee, 0 to 10' })).toHaveFocus()
  })

  it('frees a side again once the card that held it is removed', async () => {
    logObservation({ clientId: mira, source: 'home', selections: [{ region: 'shoulder', side: 'right', pain: 3 }] })
    const user = userEvent.setup()
    open()
    const recent = (name: RegExp) => within(screen.getByRole('region', { name: 'Recently recorded' })).getByRole('button', { name })
    await user.click(recent(/^Left shoulder/))
    await score(user, 'Left shoulder', '5')
    await user.click(screen.getByRole('button', { name: 'Another spot' }))
    await user.click(recent(/^Right shoulder/))
    expect(within(card('Right shoulder')).getByRole('button', { name: 'Both' })).toHaveAccessibleDescription('Left shoulder is already added')
    await user.click(screen.getByRole('button', { name: 'Remove Left shoulder' }))
    const both = within(card('Right shoulder')).getByRole('button', { name: 'Both' })
    expect(both).not.toHaveAttribute('aria-disabled')
    await user.click(both)
    expect(screen.getByRole('heading', { name: 'Shoulders' })).toBeInTheDocument()
  })

  it('records both sides as two entries', async () => {
    const user = userEvent.setup()
    open()
    await fromList(user, 'Calf')
    await user.click(screen.getByRole('button', { name: 'Both' }))
    await score(user, 'Calves', '3')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(store().observations.at(-1)?.entries).toEqual([
      { region: 'calf', side: 'left', pain: 3 },
      { region: 'calf', side: 'right', pain: 3 },
    ])
  })

  it('keeps what was entered when the page is closed, and forgets it once saved', async () => {
    const user = userEvent.setup()
    const first = open()
    await fromList(user, 'Knee')
    await score(user, 'Left knee', '4')
    await user.click(screen.getByRole('button', { name: 'Add a note or time' }))
    await user.type(screen.getByLabelText(/Anything to add/), 'Stairs.')
    first.unmount()

    const second = open()
    expect(screen.getByRole('slider', { name: 'Pain in Left knee, 0 to 10' })).toHaveAttribute('aria-valuetext', '4 out of 10, moderate')
    expect(screen.getByLabelText(/Anything to add/)).toHaveValue('Stairs.')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    second.unmount()
    open()
    expect(screen.queryByRole('slider')).toBeNull()
  })

  it('keeps everything on screen and says so when the save fails', async () => {
    useDemoStore.setState({
      logObservation: () => {
        throw new Error('storage is full')
      },
    })
    const user = userEvent.setup()
    open()
    await fromList(user, 'Knee')
    await score(user, 'Left knee', '4')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Everything you entered is still here')
    expect(screen.getByRole('slider', { name: 'Pain in Left knee, 0 to 10' })).toHaveAttribute('aria-valuetext', '4 out of 10, moderate')
  })

  it('promises no reader while health details are private', async () => {
    act(() => void store().updateConsent(mira, 'healthData', false))
    const user = userEvent.setup()
    open()
    await fromList(user, 'Knee')
    await score(user, 'Left knee', '4')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('status')).toHaveTextContent('Only you can see it. Your health details are private.')
    expect(screen.getByRole('status')).not.toHaveTextContent(/will see/)
  })
})
