import { describe, expect, it } from 'vitest'
import { MAX_SPOTS, easeHeat, heatIntensity, heatRadius, type HeatMarker, type HeatSpot } from './heat'

const marker = (area: HeatMarker['area'], pain: number, tone: HeatMarker['tone'] = 'default'): HeatMarker => ({ area, pain, tone })
const run = (spots: HeatSpot[], markers: HeatMarker[], ms: number) => {
  let moving = true
  for (let t = 0; t < ms; t += 16) moving = easeHeat(spots, markers, 16)
  return moving
}

describe('heat on the figure', () => {
  it('moves most of the way to a new score in about 400 ms, through the scores between', () => {
    const spots: HeatSpot[] = []
    easeHeat(spots, [marker('shoulder:left', 8)], Infinity)
    run(spots, [marker('shoulder:left', 2)], 100)
    expect(spots[0]?.pain).toBeGreaterThan(2.5)
    expect(spots[0]?.pain).toBeLessThan(7.5)
    run(spots, [marker('shoulder:left', 2)], 304)
    expect(spots[0]?.pain).toBeLessThan(2.4)
    expect(run(spots, [marker('shoulder:left', 2)], 1200)).toBe(false)
    expect(spots[0]?.pain).toBe(2)
  })

  it('follows a curve scrubbed 60 times a second, up and down, without a jump or a stall', () => {
    const spots: HeatSpot[] = []
    const curve = (frame: number) => 5 + 3 * Math.sin(frame / 40)
    easeHeat(spots, [marker('shoulder:left', curve(0))], Infinity)
    let previous = spots[0]?.pain ?? 0
    for (let frame = 1; frame <= 500; frame += 1) {
      easeHeat(spots, [marker('shoulder:left', curve(frame))], 1000 / 60)
      const pain = spots[0]?.pain ?? 0
      expect(Math.abs(pain - previous)).toBeLessThan(0.1)
      // Never further behind than the curve travels in about a fifth of a second.
      expect(Math.abs(pain - curve(frame))).toBeLessThan(0.75)
      previous = pain
    }
  })

  it('cools an area that is no longer marked, then forgets it', () => {
    const spots: HeatSpot[] = []
    easeHeat(spots, [marker('knee:right', 6), marker('calf:left', 4)], Infinity)
    easeHeat(spots, [marker('calf:left', 4)], 16)
    expect(spots.map((spot) => spot.area)).toContain('knee:right')
    expect(run(spots, [marker('calf:left', 4)], 2000)).toBe(false)
    expect(spots.map((spot) => spot.area)).toEqual(['calf:left'])
  })

  it('settles at once when motion is reduced', () => {
    const spots: HeatSpot[] = []
    expect(easeHeat(spots, [marker('hip:left', 7, 'selected')], Infinity)).toBe(false)
    expect(spots[0]).toMatchObject({ pain: 7, strength: 1, selected: 1, muted: 0 })
  })

  it('keeps the strongest areas when there are more than the shader can light', () => {
    const areas = ['neck', 'shoulder', 'hip', 'knee', 'calf', 'foot', 'hand'].flatMap((region) => [`${region}:left`, `${region}:right`]) as HeatMarker['area'][]
    const spots: HeatSpot[] = []
    easeHeat(spots, areas.map((area, index) => marker(area, index % 11)), Infinity)
    expect(spots).toHaveLength(MAX_SPOTS)
    expect(Math.max(...spots.map((spot) => spot.pain))).toBe(10)
    expect(spots.filter((spot) => spot.pain === 0)).toHaveLength(0)
  })

  it('makes more pain both wider and stronger', () => {
    expect(heatRadius(8)).toBeGreaterThan(heatRadius(3))
    expect(heatIntensity(8)).toBeGreaterThan(heatIntensity(3) * 1.5)
  })
})
