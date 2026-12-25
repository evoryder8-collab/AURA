import { describe, expect, it } from 'vitest'
import { along, drawnCurve, samplePath, soften, traceCurve } from './curve'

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
    expect(samplePath(drawnCurve(curve([40]), 7))).toBe('')
  })

  it('still meets entries hours apart between others days apart', () => {
    const points = [{ x: 0, y: 40 }, { x: 60, y: 40 }, { x: 70, y: 90 }, { x: 80, y: 40 }, { x: 140, y: 60 }]
    const drawn = drawnCurve(points, 12)
    for (const point of points) expect(Math.abs(along(drawn, 'x', point.x).y - point.y)).toBeLessThan(6)
  })

  it('rounds a drop into a flat run without leaving the recorded range or moving its ends', () => {
    const points = [{ x: 0, y: 10 }, { x: 8, y: 30 }, { x: 60, y: 30 }, { x: 100, y: 80 }]
    const sharp = traceCurve(points, 3)
    const soft = soften(sharp, 7)
    expect(soft[0]).toMatchObject({ x: 0, y: 10 })
    expect(soft.at(-1)).toMatchObject({ x: 100, y: 80 })
    soft.slice(1).forEach((sample, index) => expect(sample.y).toBeGreaterThanOrEqual(soft[index]!.y - 0.001))
    const angle = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.atan2(b.y - a.y, b.x - a.x)
    const sharpest = (line: typeof soft) => Math.max(...line.slice(2).map((next, index) => Math.abs(angle(line[index + 1]!, next) - angle(line[index]!, line[index + 1]!))))
    expect(sharpest(soft)).toBeLessThan(sharpest(sharp))
  })
})
