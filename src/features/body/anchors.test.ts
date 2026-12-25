import { describe, expect, it } from 'vitest'
import { BODY_REGIONS, areaKey, surfaceOf, type BodyFigure } from '@/domain/care'
import { BODY_ANCHORS, anchorFor, anchorVisible, nearestAnchor } from './anchors'

const FIGURES: BodyFigure[] = ['female', 'male']

describe.each(FIGURES)('anchors on the %s figure', (figure) => {
  const need = (area: Parameters<typeof anchorFor>[1]) => {
    const anchor = anchorFor(figure, area)
    if (!anchor) throw new Error(`missing ${area}`)
    return anchor
  }

  it('covers every region and side a client can choose, once', () => {
    const areas = BODY_ANCHORS[figure].map((anchor) => anchor.area)
    expect(new Set(areas).size).toBe(areas.length)
    for (const anchor of BODY_ANCHORS[figure]) expect(anchor.surface).toBe(surfaceOf(anchor.region, anchor.side))
    expect([...areas].sort()).toEqual(BODY_REGIONS.flatMap((region) => region.sides.map((side) => areaKey(region.id, side))).sort())
  })

  it('keeps anatomical left on +X, right on -X, mirrored', () => {
    for (const left of BODY_ANCHORS[figure].filter((anchor) => anchor.side === 'left')) {
      const right = need(areaKey(left.region, 'right'))
      expect(left.position[0]).toBeGreaterThan(0)
      expect(right.position[0]).toBeLessThan(0)
      expect(Math.abs(left.position[1] - right.position[1])).toBeLessThan(0.02)
      expect(right.surface).toBe(left.surface)
    }
  })

  it('stands on the ground, head up, facing +Z', () => {
    expect(need('foot:left').position[1]).toBeLessThan(0.15)
    expect(need('head:centre').position[1]).toBeGreaterThan(1.4)
    expect(need('chest:centre').normal[2]).toBeGreaterThan(0.5)
    expect(need('mid_back:centre').normal[2]).toBeLessThan(-0.5)
  })

  it('flags a calf as hidden from the front and visible from the back', () => {
    expect(anchorVisible(need('calf:right'), 'front')).toBe(false)
    expect(anchorVisible(need('calf:right'), 'back')).toBe(true)
  })

  it('answers a tap on any area with that area', () => {
    for (const anchor of BODY_ANCHORS[figure]) {
      const face = anchor.surface === 'back' ? 'back' : 'front'
      expect(nearestAnchor(figure, anchor.position, face)?.area).toBe(anchor.area)
    }
  })
})

it('gives each figure its own proportions', () => {
  expect(anchorFor('male', 'shoulder:left')?.position[0]).toBeGreaterThan(anchorFor('female', 'shoulder:left')?.position[0] ?? 1)
  expect(anchorFor('male', 'head:centre')?.position[1]).toBeGreaterThan(anchorFor('female', 'head:centre')?.position[1] ?? 9)
})
