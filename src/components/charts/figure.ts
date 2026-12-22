/**
 * The small person in MovementArc, built from numbers so it can really move: every limb is a
 * tapered tube along a line of joints, and the trunk bends along its own spine. Shapes only; the
 * light and colour are given by the component.
 */

export type Movement = 'neck_rotation' | 'shoulder_flexion' | 'shoulder_abduction' | 'shoulder_external_rotation' | 'trunk_flexion'

type Joint = readonly [x: number, y: number, radius: number]
type Spot = readonly [x: number, y: number]
type Look = { readonly key: string; readonly tone: 'body' | 'limb' }
/** A limb along its joints, or a closed outline around a centre. */
export type Shape = Look & ({ readonly joints: readonly Joint[] } | { readonly outline: readonly Spot[]; readonly centre: Spot })

/** The shape's path at `size` (1 is its edge). Smaller sizes lean to the upper left, which models its light. */
export function layer(shape: Shape, size: number): string {
  const lean = (1 - size) * -0.42
  if ('joints' in shape) return tube(shape.joints, size, [lean, lean])
  const [cx, cy] = shape.centre
  return contour(shape.outline.map(([x, y]) => [cx + (x - cx) * size + lean * 20, cy + (y - cy) * size + lean * 20] as const))
}

/** A smooth closed line through its points. */
function contour(points: readonly Spot[]): string {
  const at = (index: number) => points[(index + points.length) % points.length] as Spot
  const parts = points.map((_, index) => {
    const [a, b, c, d] = [at(index - 1), at(index), at(index + 1), at(index + 2)]
    const near = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6]
    const far = [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6]
    return `C${[...near, ...far, ...c].map((value) => value.toFixed(1)).join(' ')}`
  })
  return `M${at(0)[0].toFixed(1)} ${at(0)[1].toFixed(1)}${parts.join('')}Z`
}

const RAD = Math.PI / 180

/** Catmull-Rom through joints, x, y and radius alike. */
function flow(joints: readonly Joint[], per = 6): Joint[] {
  const at = (index: number) => joints[Math.min(joints.length - 1, Math.max(0, index))] as Joint
  const out: Joint[] = []
  for (let index = 0; index < joints.length - 1; index += 1) {
    const [a, b, c, d] = [at(index - 1), at(index), at(index + 1), at(index + 2)]
    for (let step = 0; step < per; step += 1) {
      const t = step / per
      const mix = (axis: 0 | 1 | 2) =>
        0.5 * (2 * b[axis] + (c[axis] - a[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t ** 2 + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t ** 3)
      out.push([mix(0), mix(1), Math.max(0.5, mix(2))])
    }
  }
  out.push(at(joints.length - 1))
  return out
}

/** The outline of a tapered tube with round ends. */
function tube(joints: readonly Joint[], shrink = 1, shift: readonly [number, number] = [0, 0]): string {
  const line = flow(joints)
  const place = ([x, y, r]: Joint): Joint => [x + shift[0] * r, y + shift[1] * r, r * shrink]
  const heading = (index: number) => {
    const a = line[Math.max(0, index - 1)] as Joint
    const b = line[Math.min(line.length - 1, index + 1)] as Joint
    return Math.atan2(b[1] - a[1], b[0] - a[0])
  }
  const points: string[] = []
  const dot = (joint: Joint, angle: number) => {
    const [x, y, r] = place(joint)
    points.push(`${(x + Math.cos(angle) * r).toFixed(1)} ${(y + Math.sin(angle) * r).toFixed(1)}`)
  }
  line.forEach((joint, index) => dot(joint, heading(index) - Math.PI / 2))
  const end = line.length - 1
  for (let step = 1; step < 9; step += 1) dot(line[end] as Joint, heading(end) - Math.PI / 2 + (Math.PI * step) / 9)
  for (let index = end; index >= 0; index -= 1) dot(line[index] as Joint, heading(index) + Math.PI / 2)
  for (let step = 1; step < 9; step += 1) dot(line[0] as Joint, heading(0) + Math.PI / 2 + (Math.PI * step) / 9)
  return `M${points.join('L')}Z`
}

/** From (x, y), `length` along `angle`: 0 points up, positive turns to the right of the picture. */
const reach = (x: number, y: number, angle: number, length: number): readonly [number, number] => [x + Math.sin(angle * RAD) * length, y - Math.cos(angle * RAD) * length]

/** A straight limb from a joint: distances and radii along it. */
const limb = (x: number, y: number, angle: number, profile: ReadonlyArray<readonly [number, number]>): Joint[] =>
  profile.map(([distance, radius]) => [...reach(x, y, angle, distance), radius])

const ARM: ReadonlyArray<readonly [number, number]> = [
  [0, 11.5],
  [14, 11],
  [34, 8.6],
  [52, 7.2],
  [62, 7.8],
  [82, 5.6],
  [92, 4.6],
  [99, 5.6],
  [108, 5],
  [116, 2.6],
]

export type Scene = {
  readonly shapes: readonly Shape[]
  /** Where the movement turns, how far out its arc is drawn, and where zero points (0 is up). */
  readonly pivot: readonly [number, number]
  readonly radius: number
  readonly zero: number
  /** +1 when the arc grows clockwise on the picture. */
  readonly turn: 1 | -1
  /** Left, top and width of the picture that holds the whole movement; its shape is always FRAME. */
  readonly box: readonly [number, number, number]
}

/** Height of every picture for a width of 1, so cards in a row stay level. */
export const FRAME = 0.95

/** Everything is drawn for the side that opens to the right of the picture; the component mirrors it for the other. */
export function pose(movement: Movement, degrees: number): Scene {
  switch (movement) {
    case 'shoulder_abduction':
      return front(degrees)
    case 'shoulder_flexion':
      return side(degrees)
    case 'trunk_flexion':
      return bend(degrees)
    case 'neck_rotation':
      return above(degrees, 0)
    case 'shoulder_external_rotation':
      return above(0, degrees)
  }
}

function front(degrees: number): Scene {
  const x = 118
  const pivot = [x + 34, 113] as const
  return {
    box: [30, -31, 308],
    pivot,
    radius: 128,
    zero: 180,
    turn: -1,
    shapes: [
      { key: 'far', tone: 'body', joints: limb(x - 34, 113, 187, ARM) },
      { key: 'neck', tone: 'body', joints: [[x, 68, 9], [x, 82, 9.4], [x, 97, 13]] },
      { key: 'trunk', tone: 'body', joints: [[x, 100, 13], [x, 107, 27], [x, 117, 35], [x, 136, 34.5], [x, 160, 28.5], [x, 180, 26.5], [x, 204, 31.5], [x, 236, 33], [x, 266, 31]] },
      { key: 'head', tone: 'body', joints: [[x, 41, 16], [x, 50, 17.4], [x, 61, 14.4], [x, 69, 9.6]] },
      { key: 'arm', tone: 'limb', joints: limb(pivot[0], pivot[1], 180 - degrees, ARM) },
    ],
  }
}

function side(degrees: number): Scene {
  const x = 96
  const pivot = [x - 1, 113] as const
  return {
    box: [4, -31, 308],
    pivot,
    radius: 128,
    zero: 180,
    turn: -1,
    shapes: [
      { key: 'neck', tone: 'body', joints: [[x + 1, 70, 9.5], [x - 2, 84, 10], [x - 5, 98, 13]] },
      { key: 'trunk', tone: 'body', joints: [[x - 5, 104, 15], [x - 2, 122, 20.5], [x + 1, 144, 19.5], [x + 3, 166, 16.5], [x - 1, 188, 18.5], [x - 5, 208, 21.5], [x - 1, 234, 19], [x + 2, 262, 17]] },
      profileHead(x + 1, 70, 0),
      { key: 'arm', tone: 'limb', joints: limb(pivot[0], pivot[1], 180 - degrees, ARM) },
    ],
  }
}

const PROFILE: readonly Spot[] = [
  [0, -23], [9.5, -21], [16, -13.5], [17.6, -5], [17.4, 0.5], [22.6, 8.4], [18.8, 10.8], [19.8, 14], [18.2, 17], [18.4, 21], [13.5, 24.4], [4.5, 20.5], [-3, 17.5], [-12, 13.5], [-19, 5.5], [-21.2, -5], [-17.4, -16], [-9.5, -21.8],
]

/** A head seen from the side, facing right, tipped forward by `tilt` on the top of the neck at (x, y). */
function profileHead(x: number, y: number, tilt: number): Look & { readonly outline: readonly Spot[]; readonly centre: Spot } {
  const [c, s] = [Math.cos(tilt * RAD), Math.sin(tilt * RAD)]
  const at = (dx: number, dy: number): Spot => [x + (dx + 6) * c - (dy - 12) * s, y + (dx + 6) * s + (dy - 12) * c]
  return { key: 'head', tone: 'body', outline: PROFILE.map(([dx, dy]) => at(dx, dy)), centre: at(-1, -3) }
}

function bend(degrees: number): Scene {
  const hip = [104, 138] as const
  // The spine shares the bend out, a little more towards the top, as a back does.
  const steps = 7
  const spine: Joint[] = [[hip[0], hip[1] + 4, 17]]
  const girth = [16.5, 14.5, 15, 17.5, 17, 13, 8]
  let [x, y] = hip as readonly [number, number]
  let angle = 0
  for (let step = 0; step < steps; step += 1) {
    angle = degrees * (0.5 + (step / (steps - 1)) * 0.78) - 3
    ;[x, y] = reach(x, y, angle, 10.6)
    spine.push([x, y, girth[step] as number])
  }
  const shoulder = spine[5] as Joint
  const legs: Joint[] = [[hip[0] - 1, hip[1], 18], [hip[0] + 1, 160, 14.5], [hip[0] + 3, 184, 9.8], [hip[0] - 1, 204, 9.6], [hip[0] - 1, 226, 6], [hip[0], 238, 5.6]]
  return {
    box: [28, -8, 274],
    pivot: hip,
    radius: 122,
    zero: 0,
    turn: 1,
    shapes: [
      { key: 'legs', tone: 'body', joints: legs },
      { key: 'foot', tone: 'body', joints: [[hip[0] - 3, 241, 5], [hip[0] + 9, 243, 4.2], [hip[0] + 19, 245, 2.8]] },
      { key: 'spine', tone: 'limb', joints: spine },
      { ...profileHead(x, y, angle), tone: 'limb' },
      { key: 'arm', tone: 'limb', joints: limb(shoulder[0], shoulder[1], 180 - Math.min(18, degrees * 0.12), ARM.map(([distance, radius]) => [distance * 0.7, radius * 0.72] as const)) },
    ],
  }
}

function above(turnHead: number, open: number): Scene {
  const [x, y] = open > 0 || turnHead === 0 ? [112, 150] : [160, 158]
  const rotation = turnHead > 0 || open === 0 ? turnHead : 0
  const spot = (angle: number, distance: number, r: number): Joint => [...reach(x, y, angle, distance), r]
  const elbow = [x + 62, y + 12] as const
  const rotating = open > 0
  return {
    box: rotating ? [30, -8, 270] : [68, -5, 238],
    pivot: rotating ? elbow : [x, y],
    radius: rotating ? 100 : 112,
    zero: 0,
    turn: 1,
    shapes: [
      { key: 'back', tone: 'body', joints: [[x - 60, y + 13, 15], [x - 34, y + 11, 21], [x, y + 9, 24], [x + 34, y + 11, 21], [x + 60, y + 13, 15]] },
      ...(rotating
        ? ([
            { key: 'other', tone: 'body', joints: [[x - 62, y + 12, 11], [x - 61, y - 14, 8.5], [x - 58, y - 40, 5.6], [x - 57, y - 50, 6], [x - 56, y - 62, 3]] },
            { key: 'arm', tone: 'limb', joints: limb(elbow[0], elbow[1], open, [[0, 11.5], [16, 9.6], [40, 7], [54, 5], [62, 6.2], [72, 5.4], [82, 2.8]]) },
          ] satisfies Shape[])
        : []),
      { key: 'ear-left', tone: rotating ? 'body' : 'limb', joints: [spot(rotation - 97, 27, 4), spot(rotation - 84, 27.5, 3.4)] },
      { key: 'ear-right', tone: rotating ? 'body' : 'limb', joints: [spot(rotation + 97, 27, 4), spot(rotation + 84, 27.5, 3.4)] },
      { key: 'nose', tone: rotating ? 'body' : 'limb', joints: [spot(rotation, 26, 6), spot(rotation, 38, 2.8)] },
      { key: 'crown', tone: rotating ? 'body' : 'limb', joints: [spot(rotation + 180, 9, 26), spot(rotation, 0, 27), spot(rotation, 9, 23.5)] },
    ],
  }
}
