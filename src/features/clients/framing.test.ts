import { describe, expect, it } from 'vitest'
import { framing, strongestFace } from './framing'

describe('strongestFace', () => {
  it('opens on the side of the strongest point, whatever order the points come in', () => {
    const points = [
      { area: 'abdomen:centre', pain: 2 },
      { area: 'lower_back:centre', pain: 7 },
    ] as const
    expect(strongestFace('female', points)).toBe('back')
    expect(strongestFace('male', [...points].reverse())).toBe('back')
    expect(strongestFace('female', [{ area: 'abdomen:centre', pain: 8 }, points[1]])).toBe('front')
  })

  it('shows the front when nothing is recorded', () => {
    expect(strongestFace('female', [])).toBe('front')
  })
})

describe('framing', () => {
  it('steps in close to one region and stands back when the areas are far apart', () => {
    expect(framing([0.42]).zoom).toBeGreaterThan(1)
    expect(framing([0.42]).middle).toBeCloseTo(0.42)
    expect(framing([0.15, 0.95])).toEqual({ zoom: 1, middle: 0.5 })
    expect(framing([])).toEqual({ zoom: 1, middle: 0.5 })
  })
})
