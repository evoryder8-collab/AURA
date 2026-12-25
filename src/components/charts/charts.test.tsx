import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnimatedNumber, CometField, CometTracks, DayRibbon, IndexArc, JourneyCurve, LevelBars, MinutesGift, MovementArc, ResponseStrip, Spark } from '.'
import { daySpan } from './day-span'
import { useReveal } from './motion'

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

  it('follows a cursor it is given', () => {
    const { rerender } = render(<JourneyCurve label="Left shoulder pain" entries={ENTRIES} cursor={ENTRIES[0]!.at} />)
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('7 out of 10'))
    rerender(<JourneyCurve label="Left shoulder pain" entries={ENTRIES} cursor={ENTRIES[1]!.at} />)
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('5 out of 10'))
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

  it('says when there is nothing yet', () => {
    render(<JourneyCurve label="Left shoulder pain" entries={[]} />)
    expect(screen.getByText('No entries yet')).toBeVisible()
  })
})

describe('the entrance', () => {
  function Probe({ onFrame }: { onFrame: (progress: number) => void }) {
    const { ref, phase } = useReveal<HTMLDivElement>({ onFrame })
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
        <MovementArc movement="neck_rotation" side="left" label="Turning left" first={45} latest={68} typical={80} />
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

  it('adds up gifted minutes and leaves out visits without any', () => {
    render(<MinutesGift parts={[{ id: 'a', name: 'Ada', minutes: 35 }, { id: 'b', name: 'Bo', minutes: 10 }, { id: 'c', name: 'Cy', minutes: 0 }]} />)
    expect(screen.getByText('45', { selector: '.visually-hidden' })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })
})
