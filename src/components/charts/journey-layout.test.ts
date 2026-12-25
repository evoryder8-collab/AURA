import { describe, expect, it } from 'vitest'
import { layoutJourney, type JourneyEntry } from './journey-layout'

const DAY = 86_400_000
const START = Date.parse('2026-11-02T09:00:00Z')
const entries = (values: Array<[day: number, value: number]>): JourneyEntry[] => values.map(([day, value]) => ({ id: `d${day}`, at: START + day * DAY, value }))
const layout = (values: Array<[number, number]>, extra: Partial<Parameters<typeof layoutJourney>[0]> = {}) =>
  layoutJourney({ entries: entries(values), visits: [], from: undefined, to: undefined, now: START + 60 * DAY, width: 340, height: 324, ...extra })

describe('layoutJourney', () => {
  it('puts less pain lower and leaves the plot for nobody', () => {
    const { points, box } = layout([[0, 10], [3, 6], [6, 0]])
    expect(points.map((point) => point.y)).toEqual([...points.map((point) => point.y)].sort((a, b) => a - b))
    expect(points[0]!.y).toBeCloseTo(box.top)
    expect(points[2]!.y).toBeCloseTo(box.bottom)
  })

  it('keeps mild pain low in the plot, however mild all of it was', () => {
    const mild = layout([[0, 3], [6, 2]])
    const strong = layout([[0, 7], [6, 2]])
    expect(mild.points[1]!.y).toBeCloseTo(strong.points[1]!.y)
    expect(mild.points[0]!.y).toBeGreaterThan(strong.points[0]!.y + 50)
  })

  it('opens the line over a long stretch without entries and never invents a height there', () => {
    const { runs, gaps, curveAt } = layout([[0, 7], [3, 6], [20, 4], [23, 3]])
    expect(runs.map((run) => run.points.length)).toEqual([2, 2])
    expect(gaps).toHaveLength(1)
    expect(curveAt(gaps[0]!.x)).toBeNull()
  })

  it('says so when nothing was recorded since', () => {
    const { trailing, last, gaps } = layout([[0, 7], [3, 6]], { to: START + 30 * DAY })
    expect(trailing).toBe(true)
    expect(gaps.at(-1)!.x).toBeGreaterThan(last!.x)
  })

  it('centres a single entry', () => {
    const { points, box, runs } = layout([[0, 5]])
    expect(points[0]!.x).toBeGreaterThan(box.left)
    expect(points[0]!.x).toBeLessThan(box.right)
    expect(runs).toHaveLength(1)
  })

  it('leaves entries outside the period out', () => {
    expect(layout([[0, 5], [10, 6], [12, 4]], { from: START + 9 * DAY }).points.map((point) => point.id)).toEqual(['d10', 'd12'])
  })

  it('shrinks the faces to marks when visits stand too close', () => {
    const visits = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `v${index}`, at: START + index * 2 * DAY, name: 'Ada Fictional' }))
    const values: Array<[number, number]> = Array.from({ length: 15 }, (_, index) => [index * 2, 5])
    expect(layout(values, { visits: visits(3), width: 900 }).face).toBeGreaterThan(20)
    expect(layout(values, { visits: visits(15), width: 260 }).face).toBe(0)
  })

  it('keeps dates apart from each other', () => {
    const { dates } = layout([[0, 7], [7, 6], [14, 5], [21, 4]])
    const sorted = [...dates].sort((a, b) => a.left - b.left)
    sorted.slice(1).forEach((date, index) => expect(date.left).toBeGreaterThanOrEqual(sorted[index]!.left + sorted[index]!.width))
  })

  it('keeps the first score, the latest score and the words for silence apart', () => {
    const cases: Array<Array<[number, number]>> = [[[0, 7], [3, 6], [35, 2]], [[0, 9], [20, 8], [21, 2]], [[0, 5], [2, 5]], [[0, 1], [10, 10]], [[0, 10], [5, 0]]]
    for (const values of cases) {
      for (const width of [240, 340, 1000]) {
        for (const to of [undefined, START + 50 * DAY]) {
          const { figure, opening, gaps } = layout(values, { width, to })
          const boxes = [figure!, ...gaps.map((gap) => ({ left: gap.x - gap.width / 2, right: gap.x + gap.width / 2, top: gap.y - 10, bottom: gap.y + 10 }))]
          if (opening) boxes.push({ left: opening.left, right: opening.left + 40, top: opening.top, bottom: opening.top + 38 })
          const clash = boxes.some((a, index) => boxes.slice(index + 1).some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom))
          expect({ values, width, to, clash }).toEqual({ values, width, to, clash: false })
          expect(figure!.left).toBeGreaterThanOrEqual(0)
          expect(figure!.right).toBeLessThanOrEqual(width)
          expect(figure!.top).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  it('has nothing to place without entries', () => {
    const empty = layout([])
    expect(empty.points).toEqual([])
    expect(empty.last).toBeUndefined()
  })
})
