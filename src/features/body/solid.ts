/** Rigid moves in plain numbers, so a pose can be worked out (and tested) without the 3D library. */

export type Point3 = readonly [x: number, y: number, z: number]
/** Three rows. */
export type Turn = readonly [Point3, Point3, Point3]
/** x' = turn · x + shift */
export type Move = { readonly turn: Turn; readonly shift: Point3 }

const RAD = Math.PI / 180

export const STILL: Turn = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]
export const HOME: Move = { turn: STILL, shift: [0, 0, 0] }

export const add = (a: Point3, b: Point3): Point3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const minus = (a: Point3, b: Point3): Point3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const times = (a: Point3, k: number): Point3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Point3, b: Point3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Point3, b: Point3): Point3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: Point3): Point3 => times(a, 1 / Math.hypot(...a))
export const turned = (turn: Turn, a: Point3): Point3 => [dot(turn[0], a), dot(turn[1], a), dot(turn[2], a)]

/** Counter-clockwise about `axis`, seen with the axis pointing at you. */
export function about(axis: Point3, degrees: number): Turn {
  const [x, y, z] = unit(axis)
  const c = Math.cos(degrees * RAD)
  const s = Math.sin(degrees * RAD)
  const d = 1 - c
  return [
    [c + x * x * d, x * y * d - z * s, x * z * d + y * s],
    [y * x * d + z * s, c + y * y * d, y * z * d - x * s],
    [z * x * d - y * s, z * y * d + x * s, c + z * z * d],
  ]
}

const column = (turn: Turn, index: 0 | 1 | 2): Point3 => [turn[0][index], turn[1][index], turn[2][index]]
export const inverse = (turn: Turn): Turn => [column(turn, 0), column(turn, 1), column(turn, 2)]

/** First `b`, then `a`. */
export function after(a: Turn, b: Turn): Turn {
  const [x, y, z] = [column(b, 0), column(b, 1), column(b, 2)]
  const row = (r: Point3): Point3 => [dot(r, x), dot(r, y), dot(r, z)]
  return [row(a[0]), row(a[1]), row(a[2])]
}

/** The axis and angle of a turn; angles stay below 180 degrees. */
export function axisAngle(turn: Turn): { axis: Point3; degrees: number } {
  const [a, b, c] = turn
  const twice: Point3 = [c[1] - b[2], a[2] - c[0], b[0] - a[1]]
  const sine = Math.hypot(...twice) / 2
  if (sine < 1e-9) return { axis: [0, 1, 0], degrees: 0 }
  return { axis: times(twice, 0.5 / sine), degrees: Math.atan2(sine, (a[0] + b[1] + c[2] - 1) / 2) / RAD }
}

export const moved = (move: Move, a: Point3): Point3 => add(turned(move.turn, a), move.shift)
/** `turn` with `from` landing on `to`. */
export const pinned = (turn: Turn, from: Point3, to: Point3): Move => ({ turn, shift: minus(to, turned(turn, from)) })
/** `turn` around a point of the resting body, carried along by `parent`. */
export const carried = (parent: Move, turn: Turn, pivot: Point3): Move => pinned(after(parent.turn, turn), pivot, moved(parent, pivot))

export const degreesOf = (radians: number) => radians / RAD

export function ease(from: number, to: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
