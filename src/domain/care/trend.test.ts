import { describe, expect, it } from 'vitest'
import { changeAmount, changePhrase, movementTrend, thenNow, type RomMeasurement, type TrendMeasure } from './index'

const day = (offset: number) => new Date(Date.UTC(2026, 10, 1 + offset, 9)).toISOString()
const series = (measure: TrendMeasure, ...values: number[]) => {
  const trend = thenNow(measure, values.map((value, index) => ({ at: day(index), value })))
  if (!trend) throw new Error('empty series')
  return trend
}
const bend = (offset: number, degrees: number): RomMeasurement => ({
  id: `rom-${offset}`,
  clientId: 'client-1',
  therapistId: 'therapist-1',
  recordedAt: day(offset),
  movement: 'trunk_flexion',
  side: 'centre',
  degrees,
  method: 'goniometer',
})

describe('then and now', () => {
  it('compares the first and the latest entry and keeps the extremes between them', () => {
    expect(series('pain', 7, 5, 8, 2)).toMatchObject({ count: 4, first: { value: 7 }, latest: { value: 2 }, lowest: 2, highest: 8, change: -5, direction: 'lower', polarity: 'better' })
  })

  it('reads the entries in time order, whatever order they arrive in', () => {
    expect(thenNow('pain', [{ at: day(9), value: 2 }, { at: day(0), value: 7 }])?.change).toBe(-5)
    expect(thenNow('pain', [])).toBeNull()
  })

  it.each([
    ['pain', 6, 5, 'same', 'same'],
    ['pain', 6, 4, 'lower', 'better'],
    ['pain', 3, 5, 'higher', 'worse'],
    ['stiffness', 8, 3, 'lower', 'better'],
    ['ease', 2, 8, 'higher', 'better'],
    ['ease', 6, 4, 'lower', 'worse'],
    ['movement', 60, 69, 'same', 'same'],
    ['movement', 60, 70, 'higher', 'better'],
    ['movement', 90, 70, 'lower', 'worse'],
  ] as const)('%s from %i to %i is %s, which is %s', (measure, first, latest, direction, polarity) => {
    expect(series(measure, first, latest)).toMatchObject({ direction, polarity })
  })

  it('compares movement by percent of typical and speaks of it in degrees', () => {
    const trend = movementTrend([bend(0, 28), bend(30, 55)])
    expect(trend).toMatchObject({ first: { value: 47, degrees: 28 }, latest: { value: 92, degrees: 55 }, polarity: 'better' })
    expect([changePhrase(trend!), changeAmount(trend!)]).toEqual(['Up from 28° to 55°', '27° further'])
    expect(changeAmount(movementTrend([bend(0, 55), bend(30, 40)])!)).toBe('15° less')
    expect(changeAmount(movementTrend([bend(0, 55), bend(30, 52)])!)).toBe('About the same')
  })
})

describe('honest wording', () => {
  it('says how far a score moved: one point is said as one point, and is not called a change', () => {
    const cases = [series('pain', 7, 2), series('pain', 3, 6), series('pain', 5, 6), series('pain', 5)]
    expect(cases.map(changePhrase)).toEqual(['Down from 7 to 2', 'Up from 3 to 6', 'About the same', 'Recorded once'])
    expect(cases.map(changeAmount)).toEqual(['5 points lower', '3 points higher', '1 point higher', 'Recorded once'])
    expect(changeAmount(series('pain', 5, 7, 5))).toBe('About the same')
  })

  it('never says why something changed', () => {
    const spoken = (['pain', 'stiffness', 'ease', 'movement'] as const).flatMap((measure) =>
      [[8, 2], [2, 8], [40, 90], [5, 5]].flatMap((pair) =>
        [changePhrase, changeAmount].map((say) => say(series(measure, ...pair))),
      ),
    )
    for (const sentence of spoken) expect(sentence).not.toMatch(/because|thanks to|massage|treat|heal|improv|cured|\u2014| \u00b7 /i)
  })
})
