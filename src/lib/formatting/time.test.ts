import { describe, expect, it } from 'vitest'
import { daysBetween, greeting, minutesLabel, relativeDay } from './time'

describe('practice time formatting', () => {
  it('names nearby days plainly', () => {
    const now = '2026-11-23T12:00:00.000Z'
    expect(relativeDay('2026-11-23T08:00:00.000Z', now)).toBe('Today')
    expect(relativeDay('2026-11-22T12:00:00.000Z', now)).toBe('Yesterday')
    expect(relativeDay('2026-11-24T12:00:00.000Z', now)).toBe('Tomorrow')
    expect(daysBetween('2026-11-16T12:00:00.000Z', now)).toBe(7)
  })

  it.each([
    // November in Zurich is an hour ahead of UTC.
    ['2026-11-23T01:59:00.000Z', 'Good evening'],
    ['2026-11-23T02:00:00.000Z', 'Good morning'],
    ['2026-11-23T03:35:00.000Z', 'Good morning'],
    ['2026-11-23T10:59:00.000Z', 'Good morning'],
    ['2026-11-23T11:00:00.000Z', 'Good afternoon'],
    ['2026-11-23T16:59:00.000Z', 'Good afternoon'],
    ['2026-11-23T17:00:00.000Z', 'Good evening'],
    ['2026-11-23T23:30:00.000Z', 'Good evening'],
  ])('greets by the practice clock: %s is “%s”', (at, words) => {
    expect(greeting(new Date(at))).toBe(words)
  })

  it('keeps a number with its unit', () => {
    expect(minutesLabel(12)).toBe('12 minutes')
    expect(minutesLabel(1)).toBe('1 minute')
  })
})
