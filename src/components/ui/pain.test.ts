import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { painRamp } from './pain'

const css = readFileSync('src/styles/aura.css', 'utf8')
const token = (name: string) => new RegExp(`--${name}: (#[0-9a-f]{6})`).exec(css)?.[1]

describe('the pain ramp', () => {
  it('passes through the five pain tokens of the stylesheet', () => {
    expect([0, 3, 5.5, 8, 10].map(painRamp)).toEqual(['pain-0', 'pain-low', 'pain-mid', 'pain-high', 'pain-max'].map(token))
  })

  it('blends between them and never leaves the scale', () => {
    const steps = Array.from({ length: 41 }, (_, index) => painRamp(index / 4))
    expect(new Set(steps).size).toBe(41)
    expect(steps.every((colour) => /^#[0-9a-f]{6}$/.test(colour))).toBe(true)
    expect(painRamp(-2)).toBe(painRamp(0))
    expect(painRamp(14)).toBe(painRamp(10))
  })
})
