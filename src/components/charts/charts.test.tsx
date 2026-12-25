import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnimatedNumber, CometField, CometTracks, DayRibbon, GoalPath, IndexArc, JourneyCurve, LevelBars, MovementArc, ReplayButton, ResponseStrip, Spark } from '.'
import { daySpan } from './day-span'
import { useReveal } from './motion'
import { placeDates } from './text'

const DAY = 86_400_000
const START = Date.parse('2026-11-02T09:00:00Z')
const ENTRIES = [7, 5, 2].map((value, index) => ({ id: `e${index}`, at: START + index * 3 * DAY, value, source: 'logged at home' }))

describe('JourneyCurve', () => {
  const slider = () => screen.getByRole('slider', { name: 'Left shoulder pain' })

  it('speaks the latest entry at rest and steps through the others with the keyboard', () => {
    const onCursor = vi.fn()
    render(<JourneyCurve label="Left shoulder pain" entries={ENTRIES} onCursor={onCursor} />)
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('2 out of 10, mild'))

    fireEvent.keyDown(slider(), { key: 'ArrowLeft' })
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('5 out of 10'))
    expect(onCursor).toHaveBeenLastCalledWith(ENTRIES[1]!.at)

    fireEvent.keyDown(slider(), { key: 'Home' })
    expect(slider()).toHaveAttribute('aria-valuenow', '1')
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' })
    expect(slider()).toHaveAttribute('aria-valuenow', '1')
    fireEvent.keyDown(slider(), { key: 'End' })
    expect(slider()).toHaveAttribute('aria-valuenow', '3')

    fireEvent.keyDown(slider(), { key: 'Escape' })
    expect(onCursor).toHaveBeenLastCalledWith(null)
  })

  it('lets go of the entry when the finger on it turns out to be scrolling the page', () => {
    const { container } = render(<JourneyCurve label="Left shoulder pain" entries={ENTRIES} />)
    fireEvent.pointerDown(slider(), { pointerType: 'touch', clientX: 0 })
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('7 out of 10'))
    fireEvent.pointerCancel(slider(), { pointerType: 'touch' })
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('2 out of 10'))
    expect(container.querySelector('.journey__reading')).toBeNull()
  })

  it('follows a cursor it is given', () => {
    const { rerender } = render(<JourneyCurve label="Left shoulder pain" entries={ENTRIES} cursor={ENTRIES[0]!.at} />)
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('7 out of 10'))
    rerender(<JourneyCurve label="Left shoulder pain" entries={ENTRIES} cursor={ENTRIES[1]!.at} />)
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('5 out of 10'))
  })

  it('reports the light only as landed when nothing is drawn, so a figure beside it stands on the latest entry', () => {
    const onTravel = vi.fn()
    render(<JourneyCurve label="Left shoulder pain" entries={ENTRIES} onTravel={onTravel} />)
    expect(onTravel).toHaveBeenLastCalledWith(null)
  })

  it('lets go of the figure when the entries change to one while the light is on its way', () => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
    const onTravel = vi.fn()
    const { rerender } = render(<JourneyCurve label="Left shoulder pain" entries={ENTRIES} onTravel={onTravel} />)
    expect(onTravel).toHaveBeenLastCalledWith(expect.closeTo(ENTRIES[0]!.value))
    rerender(<JourneyCurve label="Left shoulder pain" entries={ENTRIES.slice(-1)} onTravel={onTravel} />)
    expect(onTravel).toHaveBeenLastCalledWith(null)
    vi.unstubAllGlobals()
  })

  it('describes the whole period, visits and silences included', () => {
    render(
      <JourneyCurve
        label="Left shoulder pain"
        entries={[...ENTRIES, { id: 'late', at: START + 40 * DAY, value: 3 }]}
        visits={[{ id: 'v', at: START, name: 'Ada Fictional' }]}
      />,
    )
    const about = document.getElementById(slider().getAttribute('aria-describedby') ?? '')
    expect(about).toHaveTextContent('4 entries')
    expect(about).toHaveTextContent('1 visit: Mon 2 Nov with Ada Fictional')
    expect(about).toHaveTextContent('No entries between Sun 8 Nov and Sat 12 Dec')
  })

  it('shows a single entry as itself, without a plot to scrub', () => {
    render(<JourneyCurve label="Left shoulder pain" entries={ENTRIES.slice(0, 1)} />)
    expect(screen.getByRole('img', { name: 'Left shoulder pain, one entry: 7 out of 10, strong, Mon 2 Nov, logged at home' })).toBeVisible()
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
  })

  it('follows the width of its card again after a single entry has stood in its place', () => {
    const observed: Element[] = []
    const Original = globalThis.ResizeObserver
    vi.stubGlobal('ResizeObserver', class extends Original { override observe(element: Element) { observed.push(element) } })
    const { container, rerender } = render(<JourneyCurve label="Left shoulder pain" entries={ENTRIES} />)
    rerender(<JourneyCurve label="Left shoulder pain" entries={ENTRIES.slice(0, 1)} />)
    rerender(<JourneyCurve label="Left shoulder pain" entries={ENTRIES} />)
    expect(observed.at(-1)).toBe(container.querySelector('figure.journey'))
    expect(observed.filter((element) => element.matches('figure.journey'))).toHaveLength(2)
    vi.unstubAllGlobals()
  })

  it('says when there is nothing yet', () => {
    render(<JourneyCurve label="Left shoulder pain" entries={[]} />)
    expect(screen.getByText('No entries yet')).toBeVisible()
  })
})

describe('the entrance', () => {
  function Probe({ onFrame, ready }: { onFrame: (progress: number) => void; ready?: boolean }) {
    const { ref, phase } = useReveal<HTMLDivElement>({ onFrame, ...(ready === undefined ? {} : { ready }) })
    return <div ref={ref} data-testid="probe" data-phase={phase} />
  }
  let watch = vi.fn()
  beforeEach(() => {
    watch = vi.fn()
    vi.stubGlobal('IntersectionObserver', class { observe = watch; disconnect = vi.fn() })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('waits until the chart is seen', () => {
    const onFrame = vi.fn()
    render(<Probe onFrame={onFrame} />)
    expect(screen.getByTestId('probe')).toHaveAttribute('data-phase', 'waiting')
    expect(watch).toHaveBeenCalled()
    expect(onFrame).toHaveBeenLastCalledWith(0)
  })

  it('holds the start until what it plays with is ready', () => {
    const { rerender } = render(<Probe onFrame={vi.fn()} ready={false} />)
    expect(screen.getByTestId('probe')).toHaveAttribute('data-phase', 'waiting')
    expect(watch).not.toHaveBeenCalled()
    rerender(<Probe onFrame={vi.fn()} ready />)
    expect(watch).toHaveBeenCalledTimes(1)
  })

  it('is born finished under reduced motion', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: query.includes('reduce') }) as MediaQueryList)
    const onFrame = vi.fn()
    render(<Probe onFrame={onFrame} />)
    expect(screen.getByTestId('probe')).toHaveAttribute('data-phase', 'done')
    expect(watch).not.toHaveBeenCalled()
    expect(onFrame).toHaveBeenLastCalledWith(1)
    vi.mocked(window.matchMedia).mockRestore()
  })

  it('never reads out a number that is still counting', () => {
    render(<AnimatedNumber value={45} />)
    expect(screen.getByText('45', { selector: '.visually-hidden' })).toBeInTheDocument()
  })
})

describe('the smaller charts', () => {
  it('reads one response at a time, silence included', () => {
    render(
      <ResponseStrip
        label="The day after"
        visits={[
          { id: 'a', at: START, value: 2, word: 'Much better', who: 'Ada Fictional' },
          { id: 'b', at: START + 7 * DAY, value: null, word: 'No reply', who: 'Bo Fictional' },
        ]}
      />,
    )
    const slider = screen.getByRole('slider', { name: 'The day after' })
    expect(slider).toHaveAttribute('aria-valuetext', expect.stringMatching(/^No reply the day after Mon 9 Nov, with Bo Fictional/))
    act(() => slider.focus())
    fireEvent.keyDown(slider, { key: 'ArrowLeft' })
    expect(slider).toHaveAttribute('aria-valuetext', expect.stringContaining('Much better'))
    fireEvent.blur(slider)
    expect(slider).toHaveAttribute('aria-valuetext', expect.stringContaining('No reply'))
  })

  it('gives levels with their scale', () => {
    render(<LevelBars label="Stiffness" ends={['Supple', 'Very stiff']} points={[{ id: 'a', at: START, value: 7 }, { id: 'b', at: START + DAY, value: 3 }]} />)
    expect(screen.getByRole('slider', { name: 'Stiffness' })).toHaveAttribute('aria-valuetext', '3 out of 10, Tue 3 Nov')
  })

  it('dates an uneven number of visits in an even rhythm that ends on the latest', () => {
    const texts = Array.from({ length: 9 }, (_, index) => ({ key: `${index}`, text: '10 Nov', x: 30 + index * 40 }))
    const keys = (narrow: boolean) => placeDates(texts, 380, narrow).map((label) => Number(label.key)).sort((a, b) => a - b)
    expect(keys(false)).toEqual([0, 2, 4, 6, 8])
    expect(keys(true)).toEqual([0, 8])
    expect(placeDates(texts.slice(0, 1), 380, true)).toHaveLength(1)
    expect(placeDates([], 380, false)).toEqual([])
  })

  it('says its summary at rest and the entry while it is read', () => {
    const { container } = render(
      <LevelBars label="Stiffness" summary="Felt by touch, 10 is very stiff" ends={['Supple', 'Very stiff']} points={[{ id: 'a', at: START, value: 7 }, { id: 'b', at: START + DAY, value: 3 }]} />,
    )
    const line = () => container.querySelector('.chart__reading')
    expect(line()).toHaveTextContent('Felt by touch, 10 is very stiff')
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Stiffness' }), { key: 'ArrowLeft' })
    expect(line()).toHaveTextContent('7 out of 10')
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Stiffness' }), { key: 'Escape' })
    expect(line()).toHaveTextContent('Felt by touch, 10 is very stiff')
  })

  it('climbs towards a goal: the first and latest rating at rest, the read one while stepping', () => {
    const points = [2, 5, 8].map((value, index) => ({ id: `g${index}`, at: START + index * 7 * DAY, value }))
    const { container, rerender } = render(<GoalPath label="Ease" points={points} />)
    const values = () => [...container.querySelectorAll('.goal-path__value')].map((item) => item.textContent)
    const slider = screen.getByRole('slider', { name: 'Ease' })
    expect(slider).toHaveAttribute('aria-valuetext', expect.stringContaining('8 out of 10'))
    expect(values()).toEqual(['2', '8'])
    // Easier is higher.
    const tops = [...container.querySelectorAll('circle')].map((dot) => Number(dot.getAttribute('cy')))
    expect(tops[0]).toBeGreaterThan(tops[1]!)
    fireEvent.keyDown(slider, { key: 'ArrowLeft' })
    expect(slider).toHaveAttribute('aria-valuetext', expect.stringContaining('5 out of 10'))
    expect(values()).toEqual(['5'])

    rerender(<GoalPath label="Ease" points={[]} />)
    expect(screen.getByText('Not rated yet')).toBeVisible()
  })

  it('leads over a long silence between ratings with dots, never with the path, and lets go when the page scrolls', () => {
    const points = [2, 5, 8].map((value, index) => ({ id: `r${index}`, at: START + (index === 2 ? 20 : index * 7) * DAY, value }))
    const { container } = render(<GoalPath label="Ease" points={points} />)
    expect(container.querySelector('.goal-path__bridge')?.getAttribute('d')?.match(/M/g)).toHaveLength(1)
    const path = [...container.querySelectorAll('path[stroke-width]')].at(-1)?.getAttribute('d') ?? ''
    expect(path.match(/M/g)).toHaveLength(1)

    const slider = screen.getByRole('slider', { name: 'Ease' })
    fireEvent.pointerDown(slider, { pointerType: 'touch', clientX: 0 })
    expect(slider).toHaveAttribute('aria-valuetext', expect.stringContaining('2 out of 10'))
    fireEvent.pointerCancel(slider, { pointerType: 'touch' })
    expect(slider).toHaveAttribute('aria-valuetext', expect.stringContaining('8 out of 10'))
  })

  it('prints the words of the replay control when asked, and always names it', () => {
    const onToggle = vi.fn()
    const { rerender } = render(<ReplayButton text label="Play again" playing={false} onToggle={onToggle} />)
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(onToggle).toHaveBeenCalledOnce()
    expect(screen.getByText('Play again')).toBeVisible()
    rerender(<ReplayButton label="Play again" playing onToggle={onToggle} />)
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
  })

  it('lets the caller say when a difference is too small to count', () => {
    const row = { id: 'turn', label: 'Turning left', change: 'About the same', detail: 'First on 10 Nov', first: { place: 0.55, text: '55°' }, latest: { place: 0.52, text: '52°' }, polarity: 'same' as const }
    const { container } = render(<CometTracks label="Then and now" rows={[row]} />)
    expect(container.querySelector('li')).toHaveAttribute('data-direction', 'same')
    expect(screen.getByRole('button')).toHaveTextContent('55° to 52°')
  })

  it('marks the direction of a change and opens its detail', () => {
    const row = { id: 'turn', label: 'Turning left', change: '8 degrees less', detail: 'First on 10 Nov' }
    const { container } = render(<CometTracks label="Then and now" rows={[{ ...row, first: { place: 0.7, text: '60°' }, latest: { place: 0.6, text: '52°' } }, { ...row, id: 'once', latest: { place: 0.6, text: '52°' } }]} />)
    expect([...container.querySelectorAll('li')].map((item) => item.dataset.direction)).toEqual(['worse', 'same'])
    const button = within(screen.getByRole('list', { name: 'Then and now' })).getAllByRole('button')[0]!
    expect(button).toHaveTextContent('60° to 52°')
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
  })

  it('names the picture of a movement, an index and a small curve', () => {
    render(
      <>
        <MovementArc figure="female" movement="neck_rotation" side="left" label="Turning left" first={45} latest={68} typical={80} />
        <IndexArc label="Index" value={64} first={43} />
        <Spark label="Neck pain" points={ENTRIES} />
        <Spark label="Empty" points={[]} />
      </>,
    )
    expect(screen.getAllByRole('img').map((image) => image.getAttribute('aria-label'))).toEqual([
      'Turning left: 68 degrees, first 45 degrees. Typical range reaches 80 degrees.',
      'Index: 64 out of 100, first 43',
      'Neck pain: from 7 to 2 out of 10, mild most recently',
    ])
  })

  it('shows a still of the same figure at the latest measurement when it cannot be drawn live', async () => {
    const { container } = render(<MovementArc figure="male" movement="shoulder_abduction" side="right" label="Lifting the right arm sideways" first={95} latest={138} typical={180} />)
    await waitFor(() => expect(container.querySelector('.movement')).toHaveAttribute('data-figure', 'still'), { timeout: 5000 })
    expect(container.querySelector('img')?.getAttribute('src')).toMatch(/body\/male\/move\/shoulder_abduction-right-140\.webp$/)
    expect(container.querySelector('.anumber__live')).toHaveTextContent('138°')
    expect([...container.querySelectorAll('.movement__marks text')].map((text) => text.textContent)).toEqual(expect.arrayContaining(['First 95°', 'Typical 180°']))
  })

  it('keeps the still while the graphics are away and shows the live figure when they return', async () => {
    let restore: () => void = () => {}
    const draw = vi.fn()
    vi.doMock('@/features/body/mover', () => ({
      createMover: (_figure: string, onContext: (available: boolean) => void) => {
        restore = () => onContext(true)
        return Promise.resolve({ available: () => false, draw, release: () => {} })
      },
    }))
    const { container } = render(<MovementArc figure="female" movement="trunk_flexion" label="Bending forward" latest={55} typical={60} />)
    await waitFor(() => expect(container.querySelector('.movement')).toHaveAttribute('data-figure', 'still'))
    act(() => restore())
    expect(container.querySelector('.movement')).toHaveAttribute('data-figure', 'live')
    expect(container.querySelector('.movement img')).toBeNull()
    vi.doUnmock('@/features/body/mover')
  })

  it('stands at the latest measurement from the start with reduced motion', () => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
    const query = vi.spyOn(window, 'matchMedia').mockImplementation((media) => ({ matches: media.includes('reduce'), media, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList)
    const { container } = render(<MovementArc figure="female" movement="trunk_flexion" label="Bending forward" first={28} latest={55} typical={60} />)
    expect(container.querySelector('.movement')).toHaveAttribute('data-phase', 'done')
    expect(container.querySelector('.anumber__live')).toHaveTextContent('55°')
    query.mockRestore()
    vi.unstubAllGlobals()
  })

  it('lists the day by time with every name in full', () => {
    const onSelect = vi.fn()
    render(
      <DayRibbon
        label="Today"
        now={START}
        onSelect={onSelect}
        bookings={[
          { id: 'late', start: START + 4 * 3_600_000, minutes: 30, name: 'Theodora Vandenberghe', state: 'later' },
          { id: 'early', start: START, minutes: 60, name: 'Mira Fictional', state: 'now' },
        ]}
      />,
    )
    const buttons = within(screen.getByRole('group', { name: 'Today' })).getAllByRole('button')
    expect(buttons.map((button) => button.querySelector('strong')?.textContent)).toEqual(['Mira Fictional', 'Theodora Vandenberghe'])
    fireEvent.click(buttons[1]!)
    expect(onSelect).toHaveBeenCalledWith('late')
  })

  it('shows where it hurts beside each visit, with the score in words for a screen reader', () => {
    render(
      <DayRibbon
        label="Today"
        now={START}
        bookings={[
          { id: 'a', start: START, minutes: 90, name: 'Mira Fictional', state: 'next', detail: 'Left shoulder', pain: 5 },
          { id: 'b', start: START + 3 * 3_600_000, minutes: 60, name: 'Jo Fictional', state: 'later', detail: 'First visit' },
        ]}
      />,
    )
    const day = within(screen.getByRole('group', { name: 'Today' }))
    expect(day.getByText('Left shoulder')).toBeInTheDocument()
    expect(day.getByText(/5 out of 10/)).toBeInTheDocument()
    expect(day.getByText('First visit')).toBeInTheDocument()
    expect(day.getAllByText(/out of 10/)).toHaveLength(1)
  })

  it('spans the visits and the present, never the whole ribbon for one short visit', () => {
    const HOUR = 3_600_000
    const visit = (start: number) => ({ id: 'a', start, minutes: 60, name: 'Mira', state: 'later' as const })
    // A present close to the day joins it; a distant one does not stretch it.
    expect(daySpan([visit(START), visit(START + 6 * HOUR)], START - 50 * 60_000)[0]).toBe(START - HOUR)
    expect(daySpan([visit(START), visit(START + 6 * HOUR)], START - 9 * HOUR)).toEqual([START, START + 7 * HOUR])
    const [open, close] = daySpan([visit(START)], START)
    expect(close - open).toBe(6 * HOUR)
    expect(open).toBeLessThanOrEqual(START)
  })

  it('draws every person in the field once, and only the sentence is spoken', () => {
    const { container } = render(
      <CometField
        label="1 client lower, 1 higher."
        groups={[[{ id: 'a', name: 'Ada', first: 7, latest: 2 }], [], [{ id: 'b', name: 'Bo', first: 4, latest: 6 }]]}
      />,
    )
    expect(screen.getByRole('img', { name: '1 client lower, 1 higher.' })).toBeInTheDocument()
    expect(container.querySelectorAll('.field__one')).toHaveLength(2)
    expect(container.querySelectorAll('.field__group')).toHaveLength(2)
    expect(container.querySelectorAll('[data-rising]')).toHaveLength(1)
  })

  it('gives everyone a named row with their latest score when they are too many to stand side by side', () => {
    const many = Array.from({ length: 24 }, (_, index) => ({ id: `p${index}`, name: `Person ${index}`, first: 6, latest: index % 7 }))
    const { container } = render(<CometField label="24 clients" groups={[many.slice(0, 20), many.slice(20)]} />)
    expect([...container.querySelectorAll('.field__name')].map((name) => name.textContent)).toEqual(many.map((one) => one.name))
    expect([...container.querySelectorAll('.field__head')].map((head) => head.textContent)).toEqual(many.map((one) => String(one.latest)))
  })

  it('bridges days without an entry with dots, never with the line', () => {
    const gap = [...ENTRIES, { id: 'later', at: START + 30 * DAY, value: 3 }]
    const { container, rerender } = render(<Spark label="Neck pain" points={gap} />)
    expect(container.querySelector('.spark__bridge')?.getAttribute('d')?.match(/M/g)).toHaveLength(1)
    rerender(<Spark label="Neck pain" points={ENTRIES} ends={['2 Nov', 'Today']} />)
    expect(container.querySelector('.spark__bridge')).toHaveAttribute('d', '')
    expect(container.querySelector('.spark__first')).toHaveTextContent('7')
    expect(container.querySelector('.spark__last')).toHaveTextContent('2')
  })
})
