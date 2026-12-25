import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEMO_CLIENT_IDS } from '@/data/demo/fixtures'
import { clientSummary } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { demoAuth, renderPage, resetDemoStore } from '@/test/renderWithDemo'
import { GAP_DAYS, type Audience } from './model'
import { ProgressExplorer } from './ProgressExplorer'
import { ProgressPage } from './ProgressPage'

const { mira, noa, jonas, lena } = DEMO_CLIENT_IDS

const show = (clientId: string, audience: Audience) =>
  render(
    <MemoryRouter>
      <ProgressExplorer clientId={clientId} audience={audience} />
    </MemoryRouter>,
  )
const normal = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()
const curve = (area = 'Left shoulder') => screen.getByRole('slider', { name: `${area}, pain from 0 to 10` })
const read = (area?: string) => normal(curve(area).getAttribute('aria-valuetext'))
const entry = () => normal(document.querySelector('.journey-entry > div:not(.journey-entry__room)')?.textContent)
const table = (name: string | RegExp) => within(screen.getByRole('region', { name })).getByRole('table')
const rowsOf = (name: string | RegExp) => within(table(name)).getAllByRole('row').slice(1)

/** Every left-shoulder observation of Mira's, counted from the store, not from the chart. */
const shoulderObservations = () =>
  useDemoStore
    .getState()
    .observations.filter((item) => item.clientId === mira && item.entries.some((area) => area.region === 'shoulder' && area.side === 'left'))

describe('ProgressExplorer', () => {
  beforeEach(() => resetDemoStore())

  it('opens with the answer, read from the series the curve draws', () => {
    show(mira, 'client')
    expect(screen.getByRole('heading', { level: 1, name: 'Left shoulder, about the same at 5' })).toBeInTheDocument()
    expect(read()).toMatch(/^5 out of 10/)
    // The figure stands on the same score.
    expect(screen.getByRole('figure', { name: /^Body figure from the front\. Left shoulder: 5 out of 10/ })).toBeInTheDocument()
  })

  it('opens on the days Home summarises when the record is older, and still offers everything', () => {
    const long = Date.now() - 200 * 86_400_000
    useDemoStore.setState((state) => {
      const first = state.observations.find((item) => item.clientId === noa)
      return first ? { observations: [{ ...first, id: 'long-ago', observedAt: new Date(long).toISOString() }, ...state.observations] } : {}
    })
    show(noa, 'client')
    expect(screen.getByRole('button', { name: '90 days' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Since start' })).toHaveAttribute('aria-pressed', 'false')
    expect(curve('Lower back')).toHaveAttribute('aria-valuemax', String(clientSummary(useDemoStore.getState(), noa, Date.now())?.trend?.count))
  })

  it('turns the figure to the side where the area is', () => {
    show(noa, 'client')
    expect(screen.getByRole('figure', { name: /^Body figure from the back\. Lower back: 2 out of 10/ })).toBeInTheDocument()
  })

  it('changes the answer, the curve and the figure with the area and the range', async () => {
    const user = userEvent.setup()
    show(mira, 'client')
    await user.click(screen.getByRole('button', { name: 'Left side of neck, latest 3 out of 10' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Left side of neck, about the same at 3' })).toBeInTheDocument()
    expect(curve('Left side of neck')).toHaveAttribute('aria-valuemax', '3')
    expect(screen.getByRole('figure', { name: /Left side of neck: 3 out of 10/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '30 days' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Left side of neck, about the same, 2 then and 3 now' })).toBeInTheDocument()
    expect(curve('Left side of neck')).toHaveAttribute('aria-valuemax', '2')
    expect(rowsOf('Left side of neck, pain out of 10')).toHaveLength(2)
  })

  it('never adds a point for a confirmation, and shows the confirmation on the original entry', async () => {
    const user = userEvent.setup()
    show(mira, 'client')
    const count = shoulderObservations().length
    expect(useDemoStore.getState().confirmations.some((item) => item.clientId === mira)).toBe(true)
    expect(curve()).toHaveAttribute('aria-valuemax', String(count))
    const rows = rowsOf('Left shoulder, pain out of 10')
    expect(rows).toHaveLength(count)

    const confirmed = rows.findIndex((row) => within(row).getAllByRole('cell').at(-1)?.textContent !== 'No')
    curve().focus()
    await user.keyboard('{Home}')
    for (let step = 0; step < confirmed; step += 1) await user.keyboard('{ArrowRight}')
    expect(entry()).toMatch(/You logged this at home.*Confirmed as still accurate on/)
  })

  it('leaves a stretch without entries open and states the rule it follows', () => {
    show(mira, 'client')
    expect(document.querySelector('.journey__gap')).toHaveTextContent('No entries')
    const about = document.getElementById(curve().getAttribute('aria-describedby') ?? '')
    expect(about).toHaveTextContent(/No entries between/)
    expect(normal(screen.getByText(/passed without an entry/).textContent)).toContain(`more than ${GAP_DAYS} days`)
  })

  it('tells who recorded the entry, when, and their note', () => {
    show(mira, 'client')
    expect(entry()).toMatch(/^Latest entry, .+ You replied the day after seeing Pratana“Looser for an evening, then back to the same\.”$/)
  })

  it('reads the entries with the keyboard, the line and the figure following, and comes back to the latest', async () => {
    const user = userEvent.setup()
    show(mira, 'client')
    const rest = entry()
    curve().focus()
    await user.keyboard('{ArrowLeft}')
    const score = /^(\d+) out of 10/.exec(read())?.[1]
    expect(score).toBeDefined()
    expect(entry()).not.toBe(rest)
    expect(screen.getByRole('figure', { name: new RegExp(`Left shoulder: ${score} out of 10`) })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(entry()).toBe(rest)
  })

  it('holds one table with exactly the data the curve draws', async () => {
    const user = userEvent.setup()
    show(mira, 'client')
    curve().focus()
    await user.keyboard('{Home}')
    for (const row of rowsOf('Left shoulder, pain out of 10')) {
      const score = within(row).getAllByRole('cell')[0]?.textContent?.replace('/10', '')
      expect(read()).toMatch(new RegExp(`^${score} out of 10`))
      const [day] = entry().split(' You ')
      const [, date] = /^(?:Latest entry, .*? )?(?:\w{3} )?(\d+ \w{3})/.exec(day ?? '') ?? []
      expect(normal(within(row).getByRole('rowheader').textContent)).toContain(date)
      await user.keyboard('{ArrowRight}')
    }
  })

  it('has a table for every other chart too', () => {
    show(mira, 'client')
    for (const name of ['The day after each visit', /^“Turn to look behind the car.*ease out of 10$/, /^Turning your head to the left, measured/, /^Left shoulder, stiffness out of 10/]) {
      expect(rowsOf(name).length).toBeGreaterThan(1)
    }
  })

  it('keeps range of motion groups to one method each', () => {
    const { rom } = useDemoStore.getState()
    const sample = rom.find((item) => item.clientId === mira && item.movement === 'neck_rotation')
    if (!sample) throw new Error('fixture has no neck rotation')
    useDemoStore.setState({ rom: [...rom, { ...sample, id: 'rom-estimate', degrees: 70, method: 'visual_estimate' }] })
    show(mira, 'therapist')
    const [goniometer, estimate, ...more] = screen.getAllByRole('region', { name: 'Left neck rotation' }) as [HTMLElement, HTMLElement]
    expect(more).toHaveLength(0)
    expect(within(goniometer).getByRole('img')).toHaveAccessibleName(/52 degrees.*goniometer/i)
    expect(within(estimate).getByRole('img')).toHaveAccessibleName(/70 degrees.*visual estimate/i)
    // One estimate is not a change: it gets no "first" beside it.
    expect(within(estimate).getByRole('img')).not.toHaveAccessibleName(/first/)
    expect(rowsOf('Left neck rotation, visual estimate')).toHaveLength(1)
  })

  it('names movements in everyday words for the client and by their term for the therapist', () => {
    const client = show(noa, 'client')
    expect(screen.getByRole('region', { name: 'Bending forward' })).toBeInTheDocument()
    client.unmount()
    show(noa, 'therapist')
    expect(screen.getByRole('region', { name: 'Forward bend' })).toBeInTheDocument()
  })

  it('tells the client who measured, and the therapist also with what', () => {
    const client = show(noa, 'client')
    expect(screen.getByRole('region', { name: 'Bending forward' })).toHaveTextContent(/Measured by Pratana/)
    expect(client.container.textContent).not.toMatch(/goniometer|palpation/i)
    client.unmount()
    show(noa, 'therapist')
    expect(screen.getByRole('region', { name: 'Forward bend' })).toHaveTextContent(/Goniometer, by Pratana/)
  })

  it('says in each card how the measure went, not the overview’s numbers again', () => {
    show(noa, 'client')
    expect(screen.getByRole('heading', { name: /^Lower back stiffness, down over \d+\svisits$/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^Bending forward, further over \d+\svisits$/ })).toBeInTheDocument()
  })

  it('uses the client’s name, spelled as a name, for their therapist', () => {
    show(noa, 'therapist')
    expect(entry()).toContain('Noa logged this at home')
    expect(read('Lower back')).toContain('Noa logged this at home')
  })

  it('never uses causal or diagnostic wording', () => {
    for (const [clientId, audience] of [[mira, 'client'], [noa, 'client'], [lena, 'client']] as const) {
      const { container, unmount } = show(clientId, audience)
      expect(container.textContent).not.toMatch(/because of|caused|improved|diagnos|heal(?!th)/i)
      unmount()
    }
  })
})

describe('the overall pattern', () => {
  beforeEach(() => resetDemoStore())

  it('is labelled as a prototype for the therapist, with the engine’s own explanation one tap away', () => {
    show(mira, 'therapist')
    const panel = screen.getByRole('region', { name: /^Overall pattern, / })
    expect(within(panel).getByText('Prototype, not clinically validated')).toBeInTheDocument()
    expect(within(panel).getByText('aura-pattern-engine-v1')).toBeInTheDocument()
    expect(within(panel).getByText('prototype-v1')).toBeInTheDocument()
    expect(within(panel).getByText(/requires professional judgment/)).toBeInTheDocument()
    expect(within(panel).getByText('How this is worked out').closest('details')).not.toHaveAttribute('open')
  })

  it('says where it stops and what has moved since, so it never argues with the headline', () => {
    show(lena, 'therapist')
    // Lena’s pain rose after the last visit, which the index cannot know.
    const panel = screen.getByRole('region', { name: /^Overall pattern, .+\sup\sto\s\d+\s\w+$/ })
    expect(normal(panel.textContent)).toContain('Entries since the last visit are not counted. Right shoulder blade pain is 3 points higher since then.')
  })

  it('names no date and no change since when nothing was recorded after the last visit', () => {
    const { lastVisit } = clientSummary(useDemoStore.getState(), lena, Date.now())!
    useDemoStore.setState((state) => ({ observations: state.observations.filter((item) => item.clientId !== lena || Date.parse(item.observedAt) <= Date.parse(lastVisit!.startsAt)) }))
    show(lena, 'therapist')
    const panel = screen.getByRole('region', { name: /^Overall pattern, / })
    expect(panel).not.toHaveAccessibleName(/up\sto/)
    expect(panel.textContent).not.toMatch(/since/)
  })

  it.each([mira, noa, lena])('never reaches the client: no index, pattern, confidence, rule or version (%s)', (clientId) => {
    const { container } = show(clientId, 'client')
    expect(container.textContent).not.toMatch(/recovery index|overall pattern|prototype|clinically validated|confidence|engine|of 100/i)
    expect(container.innerHTML).not.toMatch(/index-arc|aura-pattern/)
  })
})

describe('the quiet cases', () => {
  beforeEach(() => resetDemoStore())

  it('offers the client the one thing to do before the first entry, and tells the therapist what will start it', () => {
    const client = show(jonas, 'client')
    expect(screen.getByRole('heading', { level: 1, name: 'Nothing recorded yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Log how I feel' })).toHaveAttribute('href', '/client/log')
    client.unmount()
    show(jonas, 'therapist')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Overall pattern/ })).not.toBeInTheDocument()
  })

  it('keeps figure and words on the same last known score when the range is empty', async () => {
    const user = userEvent.setup()
    const old = Date.now() - 32 * 86_400_000
    useDemoStore.setState((state) => ({ observations: state.observations.filter((item) => item.clientId !== noa || Date.parse(item.observedAt) < old) }))
    show(noa, 'client')
    await user.click(screen.getByRole('button', { name: '30 days' }))
    expect(normal(screen.getByRole('heading', { level: 1 }).textContent)).toBe('Lower back, no entries in the last 30 days')
    const score = /The last entry was (\d+)\/10/.exec(document.body.textContent ?? '')?.[1]
    expect(screen.getByRole('figure', { name: new RegExp(`Lower back: ${score} out of 10`) })).toBeInTheDocument()
    expect(document.querySelector('.body-dot')?.textContent ?? score).toBe(score)
    expect(screen.queryByRole('slider', { name: /pain from 0 to 10/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Play again' })).not.toBeInTheDocument()
  })

  it('shows the therapist nothing of what a client keeps private, and the client everything', () => {
    useDemoStore.setState((state) => ({ clients: state.clients.map((client) => (client.id === mira ? { ...client, consents: { ...client.consents, healthData: false } } : client)) }))
    const therapist = show(mira, 'therapist')
    expect(screen.getByRole('heading', { name: 'Mira keeps health details private' })).toBeInTheDocument()
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(therapist.container.textContent).not.toMatch(/shoulder|neck|out of 10|\/10|°/i)
    therapist.unmount()
    show(mira, 'client')
    expect(curve()).toBeInTheDocument()
  })
})

describe('ProgressPage', () => {
  beforeEach(() => resetDemoStore())

  it('shows only the signed-in client’s own data', () => {
    renderPage(<ProgressPage />, { path: '/client/progress', url: '/client/progress', auth: demoAuth('client', noa) })
    expect(screen.getByRole('heading', { level: 1, name: /^Lower back, down/ })).toBeInTheDocument()
    expect(screen.queryByText(/shoulder/i)).not.toBeInTheDocument()
  })
})
