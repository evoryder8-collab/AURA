import { describe, expect, it } from 'vitest'
import { painHex, painRgb } from './colors'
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

describe('pain colours', () => {
  it('start and end on the shared ramp and never jump between scores', () => {
    expect(painHex(0)).toBe('#5ef0d6')
    expect(painHex(10)).toBe('#ff4f93')
    expect(painHex(-3)).toBe(painHex(0))
    expect(painHex(14)).toBe(painHex(10))
    for (let score = 0; score < 10; score += 0.1) {
      const [a, b] = [painRgb(score), painRgb(score + 0.1)]
      expect(Math.max(...a.map((value, index) => Math.abs(value - (b[index] ?? 0))))).toBeLessThan(10)
    }
  })
})
