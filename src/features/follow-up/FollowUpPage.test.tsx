import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEMO_CLIENT_IDS } from '@/data/demo/fixtures'
import { useDemoStore } from '@/data/demo/store'
import { demoAuth, renderPage, resetDemoStore } from '@/test/renderWithDemo'
import { FollowUpPage } from './FollowUpPage'

const mira = DEMO_CLIENT_IDS.mira
const id = 'appointment-mira-v6'
const store = () => useDemoStore.getState()
const answers = () => store().followUps.filter((item) => item.appointmentId === id)

const open = (clientId: string = mira) =>
  renderPage(<FollowUpPage />, { path: '/client/follow-up/:appointmentId', url: `/client/follow-up/${id}`, auth: demoAuth('client', clientId) })

describe('The day after a visit', () => {
  beforeEach(() => {
    resetDemoStore()
    useDemoStore.setState((state) => ({ followUps: state.followUps.filter((item) => item.appointmentId !== id) }))
  })

  it('takes one face as the whole answer and keeps the words that go with it', async () => {
    const user = userEvent.setup()
    open()
    expect(screen.getAllByRole('radio').map((radio) => (radio as HTMLInputElement).labels?.[0]?.textContent)).toEqual([
      'Much better',
      'A little better',
      'About the same',
      'A little worse',
      'Much worse',
    ])
    await user.click(screen.getByRole('radio', { name: 'A little worse' }))
    await user.type(screen.getByLabelText('Anything to add?'), 'Sore since this morning.')
    await user.click(screen.getByRole('button', { name: /^Send to/ }))
    expect(answers()).toEqual([expect.objectContaining({ clientId: mira, response: -1, note: 'Sore since this morning.' })])
    expect(screen.getByRole('status')).toHaveTextContent('A little worse')
  })

  it('records only the spots that were scored', async () => {
    const user = userEvent.setup()
    open()
    const [first] = screen.getAllByRole('slider')
    if (!first) throw new Error('no spots from the visit')
    first.focus()
    await user.keyboard('2')
    await user.click(screen.getByRole('radio', { name: 'Much better' }))
    await user.click(screen.getByRole('button', { name: /^Send to/ }))
    const observation = store().observations.at(-1)
    expect(observation).toMatchObject({ source: 'follow_up', appointmentId: id })
    expect(observation?.entries).toHaveLength(1)
    expect(observation?.entries[0]?.pain).toBe(2)
  })

  it('asks for a face before it saves', async () => {
    const user = userEvent.setup()
    open()
    await user.click(screen.getByRole('button', { name: /^Send to/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('Tap the face that fits best first.')
    expect(answers()).toHaveLength(0)
  })

  it('promises no reader while health details are private', async () => {
    act(() => void store().updateConsent(mira, 'healthData', false))
    const user = userEvent.setup()
    open()
    expect(screen.queryByRole('button', { name: /^Send to/ })).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'About the same' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('status')).toHaveTextContent('Only you can see it.')
  })

  it('never opens another client’s visit', () => {
    open(DEMO_CLIENT_IDS.noa)
    expect(screen.getByText('This visit isn’t available to you.')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).toBeNull()
  })
})
