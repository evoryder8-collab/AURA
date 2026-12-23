/**
 * The heat ramp: the five pain tokens from aura.css, blended continuously in OKLab so 0 is cool
 * and 10 is hot. For pain and nothing else, and always shown with its number or word.
 */
const ANCHORS: ReadonlyArray<readonly [score: number, hex: string]> = [
  [0, '#5ef0d6'], // --pain-0
  [3, '#ffe27a'], // --pain-low
  [5.5, '#ffad5c'], // --pain-mid
  [8, '#ff6f6b'], // --pain-high
  [10, '#ff4f93'], // --pain-max
]

type Lab = readonly [number, number, number]

function toLab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function toHex([L, a, b]: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const channels = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
  return `#${channels
    .map((value) => {
      const light = Math.min(1, Math.max(0, value))
      const encoded = light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055
      return Math.round(encoded * 255)
        .toString(16)
        .padStart(2, '0')
    })
    .join('')}`
}

/** The colour of any pain level from 0 to 10, as a hex string (usable in CSS, SVG and WebGL). */
export function painRamp(value: number): string {
  const score = Math.min(10, Math.max(0, value))
  const next = ANCHORS.findIndex(([at]) => at >= score)
  const [toAt, to] = ANCHORS[next] as readonly [number, string]
  if (toAt === score) return to
  const [fromAt, from] = ANCHORS[next - 1] as readonly [number, string]
  const t = (score - fromAt) / (toAt - fromAt)
  const [a, b] = [toLab(from), toLab(to)]
  return toHex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
}

/** A recorded score's colour; the same ramp, under the name chips and markers use. */
export const painColor = painRamp

export const painWord = (score: number) =>
  score <= 0 ? 'No pain' : score <= 3 ? 'Mild' : score <= 6 ? 'Moderate' : score <= 8 ? 'Strong' : 'Severe'
