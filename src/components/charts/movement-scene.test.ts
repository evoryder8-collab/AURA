import { describe, expect, it } from 'vitest'
import type { AnatomicalSide, BodyFigure, RomMovement } from '@/domain/care'
import { composeMovement } from './movement-scene'

type Case = { movement: RomMovement; side: AnatomicalSide; first?: number; latest: number; typical: number }
const CASES: Case[] = [
  { movement: 'trunk_flexion', side: 'centre', first: 28, latest: 55, typical: 60 },
  { movement: 'trunk_flexion', side: 'centre', first: 60, latest: 58, typical: 60 },
  { movement: 'trunk_flexion', side: 'centre', latest: 15, typical: 60 },
  { movement: 'neck_rotation', side: 'left', first: 45, latest: 68, typical: 80 },
  { movement: 'neck_rotation', side: 'right', first: 60, latest: 52, typical: 80 },
  { movement: 'shoulder_abduction', side: 'left', first: 95, latest: 140, typical: 180 },
  { movement: 'shoulder_abduction', side: 'right', first: 170, latest: 178, typical: 180 },
  { movement: 'shoulder_flexion', side: 'left', first: 110, latest: 165, typical: 180 },
  { movement: 'shoulder_flexion', side: 'right', latest: 85, typical: 180 },
  { movement: 'shoulder_external_rotation', side: 'left', first: 70, latest: 45, typical: 90 },
  { movement: 'shoulder_external_rotation', side: 'right', first: 30, latest: 62, typical: 90 },
]
const SIZES = [
  [240, 300],
  [272, 300],
  [326, 352],
  [378, 408],
  [460, 430],
] as const
const NUMBER = { width: 118, height: 62 }

type Box = { x: number; y: number; w: number; h: number }
const apart = (a: Box, b: Box) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y

describe.each(['female', 'male'] as BodyFigure[])('the picture of a movement, %s', (figure) => {
  it.each(CASES)('$movement $side from $first to $latest of $typical keeps its words apart at every size', (given) => {
    for (const [width, height] of SIZES) {
      const scene = composeMovement({ figure, ...given, width, height, number: NUMBER })
      expect(scene.marks.map(({ text }) => text).toSorted()).toEqual([...(given.first === undefined ? [] : [`First ${given.first}°`]), `Typical ${given.typical}°`])
      const plate = { x: scene.corner === 'left' ? 0 : width - NUMBER.width, y: 0, w: NUMBER.width, h: NUMBER.height }
      scene.marks.forEach(({ box }, index) => {
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.x + box.w).toBeLessThanOrEqual(width)
        expect(box.y + box.h).toBeLessThanOrEqual(height)
        for (const other of [plate, ...scene.marks.slice(index + 1).map((mark) => mark.box)]) expect(apart(box, other), `${width} wide`).toBe(true)
      })
      // The light and the number's own arc stay in the picture, too, and clear of the words.
      const { light } = scene.at(given.latest)
      expect(light[0]).toBeGreaterThan(0)
      expect(light[0]).toBeLessThan(width)
      expect(light[1]).toBeGreaterThan(0)
      for (const { box } of scene.marks) expect(apart(box, { x: light[0] - 6, y: light[1] - 6, w: 12, h: 12 })).toBe(true)
    }
  })

  it.each(CASES)('$movement $side ends its arc, its light and its marks at the same angles', ({ first, ...given }) => {
    const scene = composeMovement({ figure, ...given, first, width: 326, height: 352, number: NUMBER })
    const now = scene.at(given.latest)
    const tip = now.arc(given.latest, given.latest)[0]!
    expect(Math.hypot(tip[0] - now.light[0], tip[1] - now.light[1])).toBeLessThan(1)
    for (const { key, at } of scene.marks) {
      const degrees = key === 'first' ? first! : given.typical
      const exact = now.arc(degrees, degrees)[0]!
      expect(Math.hypot(at[0] - exact[0], at[1] - exact[1])).toBeLessThan(1)
    }
  })
})

it('gives the figure most of the picture', () => {
  const { window } = composeMovement({ figure: 'female', movement: 'trunk_flexion', side: 'centre', first: 28, latest: 55, typical: 60, width: 378, height: 408, number: NUMBER })
  // She is 1.67 m tall when she stands; bent, she and her arc fill the height.
  expect(window.top - window.bottom).toBeLessThan(2.2)
})
