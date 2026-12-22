/** Pain colours for the figure, blended continuously along the shared ramp; the score is always printed beside them. */
const RAMP: ReadonlyArray<readonly [score: number, hex: number]> = [
  [0, 0x5ef0d6],
  [2, 0xffe27a],
  [5, 0xffad5c],
  [7.5, 0xff6f6b],
  [10, 0xff4f93],
]

export type Rgb = readonly [number, number, number]

const channels = (hex: number): Rgb => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]

/** sRGB channels, 0–255, for any score from 0 to 10. */
export function painRgb(score: number): Rgb {
  const at = Math.min(10, Math.max(0, score))
  const upper = Math.max(1, RAMP.findIndex(([stop]) => at <= stop))
  const [from, low] = RAMP[upper - 1] as readonly [number, number]
  const [to, high] = RAMP[upper] as readonly [number, number]
  const t = (at - from) / (to - from)
  const a = channels(low)
  const b = channels(high)
  return [0, 1, 2].map((i) => (a[i] as number) + ((b[i] as number) - (a[i] as number)) * t) as unknown as Rgb
}

export function painHex(score: number) {
  return `#${painRgb(score)
    .map((value) => Math.round(value).toString(16).padStart(2, '0'))
    .join('')}`
}
