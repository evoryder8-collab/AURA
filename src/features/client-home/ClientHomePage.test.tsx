import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { DEMO_CLIENT_IDS } from '@/data/demo/fixtures'
import { clientObservations, mainArea } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { areaKeyLabel, getRegion, parseAreaKey } from '@/domain/care'
import { demoAuth, renderPage, resetDemoStore } from '@/test/renderWithDemo'
import { ClientHomePage } from './ClientHomePage'

const { mira, noa, sage, jonas, lena } = DEMO_CLIENT_IDS
const store = () => useDemoStore.getState()
const home = (id: string) => renderPage(<ClientHomePage />, { path: '/client/home', url: '/client/home', auth: demoAuth('client', id) })
const heroTitle = () => document.querySelector('#home-hero-title')?.textContent ?? ''

const { logObservation } = store()
afterEach(() => useDemoStore.setState({ logObservation }))

/** Home, or what the next page was handed. */
function HomeThenState() {
  const { pathname, state } = useLocation()
  return pathname === '/client/home' ? <ClientHomePage /> : <output>{JSON.stringify(state)}</output>
}

describe('client home', () => {
  it('leads with the same area as the therapist’s summary for every client, Lena’s higher side first', () => {
    resetDemoStore()
    const leads = Object.values(DEMO_CLIENT_IDS).map((id) => {
      const view = home(id)
      const title = heroTitle()
      view.unmount()
      const area = mainArea(store(), id, Date.now())
      const parsed = area && parseAreaKey(area)
      // Two sides scored alike from first to last share the plural name.
      const names = parsed && area ? [areaKeyLabel(area), getRegion(parsed.region).plural] : ['Where do you feel it?']
      return { id, title, named: names.some((name) => title.startsWith(name)) }
    })
    expect(leads.filter(({ named }) => !named)).toEqual([])
    expect(leads.find(({ id }) => id === lena)?.title).toMatch(/^Right shoulder blade/)
    // Jonas has recorded nothing; everyone else has something to lead with.
    expect(leads.filter(({ title }) => title === 'Where do you feel it?').map(({ id }) => id)).toEqual([jonas])
  })

  it('records today’s score from the slider and says who sees it', async () => {
    resetDemoStore()
    const user = userEvent.setup()
    home(mira)
    const before = clientObservations(store(), mira).length
    const slider = screen.getByRole('slider', { name: 'Pain in Left shoulder, 0 to 10' })
    expect(slider).toHaveAttribute('aria-valuetext', 'Not chosen yet')
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()

    slider.focus()
    await user.keyboard('3')
    expect(slider).toHaveAttribute('aria-valuetext', '3 out of 10, mild')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    const latest = clientObservations(store(), mira)
    expect(latest).toHaveLength(before + 1)
    expect(latest.toSorted((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0]).toMatchObject({ source: 'home', entries: [{ region: 'shoulder', side: 'left', pain: 3 }] })
    expect(screen.getByRole('status')).toHaveTextContent(/Saved Wassana will see this before your visit/)
    expect(screen.queryByRole('slider')).toBeNull()
  })

  it('keeps the score and says so when the save fails', async () => {
    resetDemoStore()
    const user = userEvent.setup()
    useDemoStore.setState({
      logObservation: () => {
        throw new Error('storage is full')
      },
    })
    home(mira)
    const slider = screen.getByRole('slider')
    slider.focus()
    await user.keyboard('4')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Your score is still here')
    expect(slider).toHaveAttribute('aria-valuetext', '4 out of 10, moderate')
  })

  it('never promises a reader while health details are private', async () => {
    resetDemoStore()
    act(() => void store().updateConsent(mira, 'healthData', false))
    const user = userEvent.setup()
    home(mira)
    // Their own record stays theirs to see.
    expect(heroTitle()).toMatch(/^Left shoulder/)
    screen.getByRole('slider').focus()
    await user.keyboard('5')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('status')).toHaveTextContent('Only you can see it. Your health details are private.')
    expect(screen.queryByText(/will see this/)).toBeNull()
  })

  it('takes a score begun here along to the full page', () => {
    resetDemoStore()
    renderPage(<HomeThenState />, { path: '*', url: '/client/home', auth: demoAuth('client', mira) })
    fireEvent.keyDown(screen.getByRole('slider'), { key: '6' })
    fireEvent.click(screen.getByRole('link', { name: 'Add more' }))
    expect(screen.getByRole('status')).toHaveTextContent('{"from":"/client/home","preset":["shoulder:left"],"pain":6}')
  })

  it('asks for one thing at a time: checking in comes before today’s score', () => {
    resetDemoStore()
    home(noa)
    const visit = screen.getByRole('region', { name: 'Your next visit' })
    expect(within(visit).getByRole('link', { name: 'Check in' })).toHaveAttribute('href', expect.stringContaining('/client/arrival/'))
    expect(screen.queryByRole('slider')).toBeNull()
  })

  it('offers a booking when nothing is booked', () => {
    resetDemoStore()
    act(() => void useDemoStore.setState((state) => ({ appointments: state.appointments.filter((item) => item.clientId !== sage) })))
    home(sage)
    expect(screen.getByRole('heading', { name: 'Nothing booked yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Book a visit' })).toHaveAttribute('href', '/client/visits/book')
  })
})
