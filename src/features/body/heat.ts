import type { AreaKey } from '@/domain/care'

/** The most areas the skin shader lights at once. */
export const MAX_SPOTS = 12

export type HeatMarker = { readonly area: AreaKey; readonly pain: number; readonly tone: 'default' | 'muted' | 'selected' }

/** One warm area as it is right now, on its way to what the markers ask for. */
export type HeatSpot = {
  readonly area: AreaKey
  pain: number
  /** 0 = gone, 1 = fully lit. */
  strength: number
  /** 1 while this area is the chosen one. */
  selected: number
  /** 1 while this area is only a report nobody has confirmed. */
  muted: number
}

/** 95% of the way in about 400 ms, however often the markers change on the way. */
const EASE_MS = 135
const SETTLED = 0.004

/** Spread of the warm area on the skin, in metres. */
export const heatRadius = (pain: number) => 0.037 + 0.0034 * pain

/** How strongly the area glows: a zero is a calm trace, a ten fills the area. */
export const heatIntensity = (pain: number) => 0.34 + 0.076 * pain

/**
 * Moves every spot towards the markers by `elapsed` ms. Areas that are no longer marked cool down and
 * then leave the list. Returns whether anything is still moving. Pass `Infinity` to settle at once.
 */
export function easeHeat(spots: HeatSpot[], markers: readonly HeatMarker[], elapsed: number): boolean {
  const wanted = [...markers].sort((a, b) => b.pain - a.pain).slice(0, MAX_SPOTS)
  for (const marker of wanted) {
    if (!spots.some((spot) => spot.area === marker.area)) {
      spots.push({
        area: marker.area,
        pain: marker.pain,
        strength: 0,
        selected: marker.tone === 'selected' ? 1 : 0,
        muted: marker.tone === 'muted' ? 1 : 0,
      })
    }
  }
  const k = 1 - Math.exp(-elapsed / EASE_MS)
  let moving = false
  for (let index = spots.length - 1; index >= 0; index -= 1) {
    const spot = spots[index] as HeatSpot
    const marker = wanted.find((item) => item.area === spot.area)
    const target = {
      pain: marker?.pain ?? spot.pain,
      strength: marker ? 1 : 0,
      selected: marker?.tone === 'selected' ? 1 : 0,
      muted: marker?.tone === 'muted' ? 1 : 0,
    }
    for (const key of ['pain', 'strength', 'selected', 'muted'] as const) {
      const gap = target[key] - spot[key]
      if (Math.abs(gap) * (1 - k) < SETTLED) spot[key] = target[key]
      else {
        spot[key] += gap * k
        moving = true
      }
    }
    if (!marker && spot.strength === 0) spots.splice(index, 1)
  }
  // A leaving area may still be fading when a new one arrives; the strongest keep their place in the shader.
  spots.sort((a, b) => b.strength - a.strength)
  return moving
}
