import { describe, expect, it } from 'vitest'
import { along, monotonePath, traceCurve } from './curve'

const curve = (values: number[]) => values.map((y, index) => ({ x: index * 40, y }))

describe('the monotone curve', () => {
  it('never rises above or falls below the entries it joins', () => {
    const points = curve([70, 60, 60, 20, 55, 0])
    for (const { x, y } of traceCurve(points)) {
      const next = points.findIndex((point) => point.x >= x)
      const [a, b] = [points[Math.max(0, next - 1)]!, points[Math.max(1, next)]!]
      expect(y).toBeGreaterThanOrEqual(Math.min(a.y, b.y) - 0.001)
      expect(y).toBeLessThanOrEqual(Math.max(a.y, b.y) + 0.001)
    }
  })

  it('stays flat where nothing changed', () => {
    for (const { y } of traceCurve(curve([50, 50, 50]))) expect(y).toBeCloseTo(50, 6)
  })

  it('passes through every entry', () => {
    const points = curve([10, 80, 30, 45])
    const samples = traceCurve(points)
    for (const point of points) expect(along(samples, 'x', point.x)?.y).toBeCloseTo(point.y, 3)
  })

  it('draws no line for a single entry, which is shown as a dot', () => {
    expect(monotonePath(curve([40]))).toBe('')
    expect(traceCurve(curve([40]))).toHaveLength(1)
  })
})
