import { describe, expect, it } from 'vitest'
import { isBodyViews, placeFigure, projectFigure, type BodyViews } from './projection'

const views: BodyViews = {
  width: 1240,
  height: 3000,
  front: { left: -0.35, right: 0.35, bottom: -0.03, top: 1.68 },
  back: { left: 0.35, right: -0.35, bottom: -0.03, top: 1.68 },
  size: { width: 0.61, height: 1.65 },
}
const ROOM = { head: 40, foot: 10, side: 10 }
const project = (face: 'front' | 'back', rotation: 0 | 90 | 180 | 270) =>
  projectFigure({ figure: 'female', views, face, rotation, width: 600, height: 600, room: ROOM, areas: ['shoulder:left', 'foot:left'] })

describe('where the figure’s areas stand on a stage', () => {
  const shoulder = (face: 'front' | 'back', rotation: 0 | 90 | 180 | 270) => project(face, rotation).markers[0]

  it('keeps the left shoulder on the anatomical left through flips and turns', () => {
    expect(shoulder('front', 0)?.x).toBeGreaterThan(300)
    expect(shoulder('back', 0)?.x).toBeLessThan(300)
    expect(shoulder('front', 90)?.y).toBeGreaterThan(300)
    expect(shoulder('front', 180)?.x).toBeLessThan(300)
  })

  it('agrees with the left direction it reports for side labels', () => {
    const projection = project('back', 270)
    const marker = projection.markers[0]
    if (!marker) throw new Error('missing marker')
    const along = (marker.x - 300) * projection.leftDirection.x + (marker.y - 300) * projection.leftDirection.y
    expect(along).toBeGreaterThan(0)
  })

  it.each([0, 90, 180, 270] as const)('keeps the asked room past the head and the feet, turned %i degrees', (rotation) => {
    const stage = { width: 700, height: 600 }
    const { scale, axis, centre } = placeFigure(views.size, stage, rotation, ROOM)
    const half = (views.size.height * scale) / 2
    const [head, foot] = [1, -1].map((way) => ({ x: centre.x + axis.x * half * way, y: centre.y + axis.y * half * way }))
    // Distance from a point to the stage edge it faces along the body.
    const gap = (point: { x: number; y: number } | undefined, way: number) =>
      stage.width / 2 * Math.abs(axis.x) + (stage.height / 2) * Math.abs(axis.y) -
      way * (((point?.x ?? 0) - stage.width / 2) * axis.x + ((point?.y ?? 0) - stage.height / 2) * axis.y)
    expect(gap(head, 1)).toBeCloseTo(ROOM.head, 5)
    expect(gap(foot, -1)).toBeCloseTo(ROOM.foot, 5)
  })

  it('fits the hands on a stage too narrow for the full height', () => {
    expect(placeFigure(views.size, { width: 142, height: 2000 }, 0, ROOM).scale).toBeCloseTo(122 / 0.61)
  })

  it('refuses a malformed frame rather than placing a marker wrongly', () => {
    expect(isBodyViews(views)).toBe(true)
    expect(isBodyViews({ ...views, size: undefined })).toBe(false)
    expect(isBodyViews({ ...views, back: { ...views.back, left: null } })).toBe(false)
    expect(isBodyViews(null)).toBe(false)
  })
})
