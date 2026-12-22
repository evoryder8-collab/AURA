/** Curve maths for the charts: a monotone cubic through recorded points, so a line never overshoots a value nobody recorded. */

export type Point = { readonly x: number; readonly y: number }

/** Fritsch-Carlson tangents: zero at every turn, limited elsewhere. `points` must run left to right. */
export function monotoneTangents(points: readonly Point[]): number[] {
  const slopes = points.slice(1).map((point, index) => {
    const previous = points[index] as Point
    return (point.y - previous.y) / Math.max(1e-6, point.x - previous.x)
  })
  const tangents = points.map((_, index) => {
    const before = slopes[index - 1]
    const after = slopes[index]
    if (before === undefined) return after ?? 0
    if (after === undefined) return before
    return before * after <= 0 ? 0 : (before + after) / 2
  })
  slopes.forEach((slope, index) => {
    if (slope === 0) {
      tangents[index] = 0
      tangents[index + 1] = 0
      return
    }
    const a = (tangents[index] as number) / slope
    const b = (tangents[index + 1] as number) / slope
    const size = Math.hypot(a, b)
    if (size > 3) {
      tangents[index] = (3 * a * slope) / size
      tangents[index + 1] = (3 * b * slope) / size
    }
  })
  return tangents
}

const f = (value: number) => Math.round(value * 100) / 100

/** An SVG path through the points; one point gives an empty path (it is drawn as a dot). */
export function monotonePath(points: readonly Point[]): string {
  const [first] = points
  if (!first || points.length < 2) return ''
  const tangents = monotoneTangents(points)
  return points.slice(1).reduce((path, point, index) => {
    const previous = points[index] as Point
    const third = (point.x - previous.x) / 3
    const m0 = tangents[index] as number
    const m1 = tangents[index + 1] as number
    return `${path}C${f(previous.x + third)} ${f(previous.y + m0 * third)} ${f(point.x - third)} ${f(point.y - m1 * third)} ${f(point.x)} ${f(point.y)}`
  }, `M${f(first.x)} ${f(first.y)}`)
}

export type Sample = Point & { readonly length: number }

/** The same curve as small steps with their running length, for anything that travels along it. */
export function traceCurve(points: readonly Point[], step = 4): Sample[] {
  const tangents = monotoneTangents(points)
  const samples: Sample[] = []
  points.forEach((point, index) => {
    const next = points[index + 1]
    const count = next ? Math.max(4, Math.ceil(Math.hypot(next.x - point.x, next.y - point.y) / step)) : 1
    for (let part = 0; part < count; part += 1) {
      const t = part / count
      const width = next ? next.x - point.x : 0
      const y = next
        ? (2 * t ** 3 - 3 * t ** 2 + 1) * point.y +
          (t ** 3 - 2 * t ** 2 + t) * width * (tangents[index] as number) +
          (-2 * t ** 3 + 3 * t ** 2) * next.y +
          (t ** 3 - t ** 2) * width * (tangents[index + 1] as number)
        : point.y
      const x = point.x + width * t
      const last = samples.at(-1)
      samples.push({ x, y, length: last ? last.length + Math.hypot(x - last.x, y - last.y) : 0 })
    }
  })
  return samples
}

/**
 * Rounds the bends of a traced curve over `reach` pixels, so a drop into a flat run has no corner.
 * It averages what is there, which can never leave the recorded range, and both ends stay put.
 */
export function soften(samples: readonly Sample[], reach: number): Sample[] {
  const first = samples[0]
  const last = samples.at(-1)
  if (!first || !last) return []
  const soft: Sample[] = []
  for (const { x } of samples) {
    const half = Math.min(reach, x - first.x, last.x - x)
    let sum = 0
    for (let tap = -4; tap <= 4; tap += 1) sum += along(samples, 'x', x + (half * tap) / 5).y * (5 - Math.abs(tap))
    const y = sum / 25
    const before = soft.at(-1)
    soft.push({ x, y, length: before ? before.length + Math.hypot(x - before.x, y - before.y) : 0 })
  }
  return soft
}

/** The samples as an SVG path; a single one gives an empty path. */
export const samplePath = (samples: readonly Sample[]) => (samples.length < 2 ? '' : `M${samples.map(({ x, y }) => `${f(x)} ${f(y)}`).join('L')}`)

/** The place on a traced curve where `key` (x or length) reaches `value`, held at both ends. */
export function along(samples: readonly Sample[], key: 'x' | 'length', value: number): Sample {
  const first = samples[0] ?? { x: 0, y: 0, length: 0 }
  const last = samples.at(-1) ?? first
  if (value <= first[key]) return first
  if (value >= last[key]) return last
  let low = 0
  let high = samples.length - 1
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if ((samples[middle] as Sample)[key] <= value) low = middle
    else high = middle
  }
  const a = samples[low] as Sample
  const b = samples[high] as Sample
  const t = (value - a[key]) / Math.max(1e-6, b[key] - a[key])
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, length: a.length + (b.length - a.length) * t }
}
