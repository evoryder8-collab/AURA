import type { BodyFigure, RomMovement } from '@/domain/care'
import female from './joints-female.json'
import male from './joints-male.json'
import { STILL, about, add, after, axisAngle, carried, cross, degreesOf, dot, ease, HOME, inverse, minus, moved, pinned, times, turned, unit, type Move, type Point3, type Turn } from './solid'

/**
 * How each measured movement looks on a body. A pose is one rigid move per joint of the web model, in the order that
 * `scripts/body/rig.py` gave them; the shader blends them (see skin.ts). Everything is posed for the figure's own left
 * side: the right side is its mirror image.
 */

type Joint = 'crown' | 'sternum' | 'shoulder' | 'elbow' | 'wrist' | 'fingers' | 'hip' | 'knee' | 'ankle'
type Rig = { readonly spine: readonly Point3[]; readonly left: Record<Joint, Point3> }

const point = (values: readonly number[]): Point3 => [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0]
const rigOf = (file: typeof female): Rig => ({
  spine: file.spine.map(point),
  left: {
    crown: point(file.left.crown),
    sternum: point(file.left.sternum),
    shoulder: point(file.left.shoulder),
    elbow: point(file.left.elbow),
    wrist: point(file.left.wrist),
    fingers: point(file.left.fingers),
    hip: point(file.left.hip),
    knee: point(file.left.knee),
    ankle: point(file.left.ankle),
  },
})
const RIGS: Record<BodyFigure, Rig> = { female: rigOf(female), male: rigOf(male) }

const X: Point3 = [1, 0, 0]
const Y: Point3 = [0, 1, 0]
const Z: Point3 = [0, 0, 1]
/** The rung of the spine that carries the ribs, and with them the arms. */
const RIBS = 7

export type Pose = {
  /** 13 for the spine from pelvis to skull, 14 for each arm, 7 for each leg; left before right. */
  readonly joints: readonly Move[]
  /** The joint that moves, where it is now, and the direction of the part that moves. Both lie in the plane the arc is drawn in. */
  readonly pivot: Point3
  readonly along: Point3
}

/** Degrees each rung of the spine leans forward and turns to the left. */
type Spine = ReadonlyArray<{ readonly lean: number; readonly turn: number }>

function spineMoves(rig: Rig, spine: Spine, hipsAt: Point3): Move[] {
  const hips: Point3 = [0, rig.left.hip[1], rig.left.hip[2]]
  const moves: Move[] = []
  rig.spine.forEach((joint, index) => {
    const { lean, turn } = spine[index] ?? { lean: 0, turn: 0 }
    const whole = after(about(X, lean), about(Y, turn))
    const below = moves[index - 1]
    moves.push(below ? pinned(whole, joint, moved(below, joint)) : pinned(whole, hips, hipsAt))
  })
  return moves
}

type Arm = {
  /** The shoulder blade and collarbone, turning at the breastbone. */
  readonly girdle: Turn
  /** The whole arm, as it hangs at rest, turned in space. */
  readonly arm: Turn
  /** The axis it is raised around: past half a turn the shortest way there would be backwards. */
  readonly around?: Point3
  /** The upper arm turns outwards about its own length. */
  readonly twist?: number
  /** Degrees the elbow bends beyond the resting figure's slight bend. */
  readonly bend?: number
  /** 1 brings the forearm in line with the upper arm. */
  readonly straight?: number
  /** The palm turns forwards and up. */
  readonly palm?: number
  /** 1 brings the hand in line with the forearm; at rest it hangs a little bent. */
  readonly reach?: number
}

/** The hinge of the elbow at rest: across the upper arm, so bending brings the hand forwards. */
function hinge(rig: Rig): Point3 {
  const upper = unit(minus(rig.left.elbow, rig.left.shoulder))
  return unit(minus([-1, 0, 0], times(upper, -upper[0])))
}

/** Turns `from` towards the direction of `to`; a share of 1 gets there. */
const inLine = (from: Point3, to: Point3, share: number) => about(cross(from, to), share * degreesOf(Math.acos(Math.min(1, dot(unit(from), unit(to))))))

/** The same turn, only part of the way. */
function part(turn: Turn, share: number, around?: Point3): Turn {
  const { axis, degrees } = axisAngle(turn)
  const backwards = around && degrees > 90 && dot(axis, around) < 0
  return about(axis, (backwards ? degrees - 360 : degrees) * share)
}

function armMoves(rig: Rig, ribs: Move, { girdle, arm, around, twist = 0, bend = 0, straight = 0, palm = 0, reach = 0 }: Arm): Move[] {
  const { sternum, shoulder, elbow, wrist, fingers } = rig.left
  const held = [0.5, 1].map((share) => carried(ribs, part(girdle, share), sternum))
  const belt = held[1] as Move
  const swing = after(inverse(belt.turn), arm)
  const swung = [0.25, 0.5, 0.75, 1].map((share) => carried(belt, part(swing, share, around), shoulder))
  const upperAxis = minus(elbow, shoulder)
  const upper = [0.5, 1].map((share) => carried(swung[3] as Move, about(upperAxis, -twist * share), shoulder))
  const low = upper[1] as Move
  const elbowTurn = after(about(hinge(rig), bend), inLine(minus(wrist, elbow), upperAxis, straight))
  const bent = [0.5, 1].map((share) => carried(low, part(elbowTurn, share), elbow))
  const fore = bent[1] as Move
  const foreAxis = minus(wrist, elbow)
  const turnedOut = [0.5, 1].map((share) => carried(fore, about(foreAxis, -palm * share), elbow))
  const handTurn = inLine(minus(fingers, wrist), foreAxis, reach)
  const hands = [0.5, 1].map((share) => carried(turnedOut[1] as Move, part(handTurn, share), wrist))
  return [...held, ...swung, ...upper, ...bent, ...turnedOut, ...hands]
}

/** Degrees the shin and the thigh lean back. The foot never moves. */
function legMoves(rig: Rig, shin: number, thigh: number, pelvis: number): { moves: Move[]; hip: Point3 } {
  const { hip, knee, ankle } = rig.left
  const low = pinned(about(X, -shin), ankle, ankle)
  const kneeAt = moved(low, knee)
  const high = pinned(about(X, -thigh), knee, kneeAt)
  const hipAt = moved(high, hip)
  const between = (from: number, to: number, share: number, at: Point3, to3: Point3) => pinned(about(X, from + (to - from) * share), at, to3)
  return {
    hip: hipAt,
    moves: [
      between(pelvis, -thigh, 1 / 3, hip, hipAt),
      between(pelvis, -thigh, 2 / 3, hip, hipAt),
      high,
      between(-thigh, -shin, 0.5, knee, kneeAt),
      low,
      between(-shin, 0, 0.5, ankle, ankle),
      pinned(STILL, ankle, ankle),
    ],
  }
}

const flip = ([x, y, z]: Point3): Point3 => [-x, y, z]
/** The same move on the other side of the body. */
const mirror = ({ turn: [a, b, c], shift }: Move): Move => ({ turn: [[a[0], -a[1], -a[2]], [-b[0], b[1], b[2]], [-c[0], c[1], c[2]]], shift: flip(shift) })

const REST_ARM: Arm = { girdle: STILL, arm: STILL }
const straight: Spine = Array.from({ length: 13 }, () => ({ lean: 0, turn: 0 }))

type Parts = { spine?: Spine; left?: Arm; right?: Arm; shin?: number; thigh?: number }

function build(rig: Rig, { spine = straight, left = REST_ARM, right = REST_ARM, shin = 0, thigh = 0 }: Parts): Move[] {
  const leg = legMoves(rig, shin, thigh, spine[0]?.lean ?? 0)
  const back = spineMoves(rig, spine, [0, leg.hip[1], leg.hip[2]])
  const ribs = back[RIBS] as Move
  return [...back, ...armMoves(rig, ribs, left), ...armMoves(rig, mirror(ribs), right).map(mirror), ...leg.moves, ...leg.moves.map(mirror)]
}

// ---------- The five movements ----------

/** How far each rung leans when the whole trunk leans by 1: hips, lower back, upper back, then the neck follows. */
const CURVE = [0.5, 0.66, 0.83, 0.98, 1.08, 1.15, 1.21, 1.25, 1.27, 1.29, 1.31, 1.32, 1.33]
/** The share of the head's turn each rung has made; half of it happens just under the skull. */
const TWIST = [0, 0, 0, 0, 0, 0, 0, 0, 0.1, 0.24, 0.42, 0.68, 1]

function bendForward(rig: Rig, degrees: number): Pose {
  const share = Math.sin((Math.min(degrees, 90) * Math.PI) / 180) / Math.sin(Math.PI / 3)
  const [shin, thigh] = [4.5 * share, 9.5 * share]
  const { hip } = rig.left
  const top: Point3 = [0, (rig.spine[RIBS] ?? hip)[1], hip[2]]
  const lineOf = (scale: number) => {
    const spine = CURVE.map((part) => ({ lean: part * scale, turn: 0 }))
    const leg = legMoves(rig, shin, thigh, spine[0]?.lean ?? 0)
    const at: Point3 = [0, leg.hip[1], leg.hip[2]]
    const line = minus(moved(spineMoves(rig, spine, at)[RIBS] as Move, top), at)
    return { spine, at, line, angle: degreesOf(Math.atan2(line[2], line[1])) }
  }
  // The trunk's own line, hip to the base of the neck, leans by the measured angle; the curve is scaled to fit.
  let scale = degrees
  for (let step = 0; step < 6; step += 1) scale += degrees - lineOf(scale).angle
  const { spine, at, line } = lineOf(scale)
  // The arms hang by their own weight: straight down, a little nearer each other, the shoulder blades drawn apart.
  const inward = 7 * share
  const hang: Arm = { girdle: about(Y, -9 * share), arm: after(about(X, 4 * share), about(Z, -inward)), straight: 0.4 * share, reach: 0.6 * share }
  return { joints: build(rig, { spine, left: hang, right: hang, shin, thigh }), pivot: at, along: unit(line) }
}

function turnHead(rig: Rig, degrees: number): Pose {
  const spine = TWIST.map((share) => ({ lean: 0, turn: share * degrees }))
  const joints = build(rig, { spine })
  return { joints, pivot: rig.spine[RIBS + 1] ?? [0, 0, 0], along: turned(about(Y, degrees), Z) }
}

/** The line from the shoulder to the wrist once the elbow has straightened, before the arm is raised. */
function armLine(rig: Rig, straight: number): Point3 {
  const { shoulder, elbow, wrist } = rig.left
  const fore = minus(wrist, elbow)
  return minus(add(elbow, turned(inLine(fore, minus(elbow, shoulder), straight), fore)), shoulder)
}

/** The arm cannot hang closer to the body than it does at rest. */
const CLOSEST = 9
const lifted = (degrees: number) => (degrees >= 2 * CLOSEST ? degrees : CLOSEST + degrees ** 2 / (4 * CLOSEST))

function raiseAside(rig: Rig, degrees: number): Pose {
  const angle = lifted(degrees)
  const straight = 0.85 * ease(15, 90, angle)
  const line = armLine(rig, straight)
  const arm = about(Z, angle - degreesOf(Math.atan2(line[0], -line[1])))
  const up = ease(35, 180, angle)
  const left: Arm = { girdle: after(about(Z, 36 * up), about(Y, 8 * up)), arm, straight, twist: 62 * ease(25, 150, angle), palm: 70 * ease(25, 130, angle), reach: ease(15, 80, angle) }
  return raised(rig, left, [Math.sin((angle * Math.PI) / 180), -Math.cos((angle * Math.PI) / 180), 0])
}

function raiseForward(rig: Rig, degrees: number): Pose {
  const straight = 0.85 * ease(10, 80, degrees)
  const line = armLine(rig, straight)
  // Seen from the side the angle is exact; on the way up the arm comes in to stand beside the ear.
  const inward = 9 * ease(20, 170, degrees)
  const arm = after(about(X, -(degrees - degreesOf(Math.atan2(line[2], -line[1])))), about(Z, -inward))
  const up = ease(45, 180, degrees)
  const left: Arm = { girdle: after(about(Z, 32 * up), about(Y, -10 * ease(20, 90, degrees) * (1 - up))), arm, around: [-1, 0, 0], straight, reach: ease(15, 80, degrees) }
  return raised(rig, left, [0, -Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)])
}

function raised(rig: Rig, left: Arm, along: Point3): Pose {
  const joints = build(rig, { left })
  return { joints, pivot: moved(joints[14] as Move, rig.left.shoulder), along }
}

function turnArmOut(rig: Rig, degrees: number): Pose {
  const { elbow, wrist, shoulder } = rig.left
  // The upper arm hangs beside the ribs; the forearm is level, whatever the resting arm's own angles are.
  const upper = minus(elbow, shoulder)
  const arm = about(Z, 6 - degreesOf(Math.atan2(upper[0], -upper[1])))
  const levelled = (bend: number, twist: number) => {
    const fore = turned(about(hinge(rig), bend), minus(wrist, elbow))
    return unit(turned(arm, turned(about(upper, -twist), fore)))
  }
  let bend = 80
  let twist = degrees
  for (let step = 0; step < 12; step += 1) {
    const line = levelled(bend, twist)
    bend -= degreesOf(Math.asin(line[1]))
    twist += degrees - degreesOf(Math.atan2(line[0], line[2]))
  }
  const joints = build(rig, { left: { girdle: STILL, arm, bend, twist } })
  return { joints, pivot: moved(joints[20] as Move, elbow), along: levelled(bend, twist) }
}

const MOVEMENTS: Record<RomMovement, (rig: Rig, degrees: number) => Pose> = {
  trunk_flexion: bendForward,
  neck_rotation: turnHead,
  shoulder_abduction: raiseAside,
  shoulder_flexion: raiseForward,
  shoulder_external_rotation: turnArmOut,
}

/** As far as a body goes, in degrees; the picture stops there, whatever was measured. Skin and cloth are settled up to here (rig.py). */
export const LIMITS: Record<RomMovement, number> = { trunk_flexion: 110, neck_rotation: 95, shoulder_abduction: 200, shoulder_flexion: 200, shoulder_external_rotation: 110 }

export const clampDegrees = (movement: RomMovement, degrees: number) => Math.min(LIMITS[movement], Math.max(0, degrees))

/** The body at a measured angle. For the figure's right side, mirror the picture. */
export const poseBody = (figure: BodyFigure, movement: RomMovement, degrees: number): Pose => MOVEMENTS[movement](RIGS[figure], clampDegrees(movement, degrees))

/** Where the moving part points at an angle, on the plane it moves in. */
export function direction(movement: RomMovement, degrees: number): Point3 {
  const [s, c] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)]
  if (movement === 'trunk_flexion') return [0, c, s]
  if (movement === 'shoulder_flexion') return [0, -c, s]
  if (movement === 'shoulder_abduction') return [s, -c, 0]
  return [s, 0, c]
}

const span = (...points: Point3[]) => points.slice(1).reduce((sum, to, index) => sum + Math.hypot(...minus(to, points[index] ?? to)), 0)

/** Metres from the joint at which the arc runs: along the wrist for an arm, just past the crown for the trunk, clear of the shoulders for the head. */
export function arcRadius(figure: BodyFigure, movement: RomMovement): number {
  const { crown, shoulder, elbow, wrist, hip } = RIGS[figure].left
  if (movement === 'trunk_flexion') return crown[1] - hip[1] + 0.05
  if (movement === 'neck_rotation') return shoulder[0] + 0.12
  return movement === 'shoulder_external_rotation' ? span(elbow, wrist) : span(shoulder, elbow, wrist)
}

export type Ball = { readonly at: Point3; readonly radius: number; /** Part of the arm on the figure's other side. */ readonly far: boolean }

/** The posed body as a few dozen balls: enough to keep words and numbers off it. */
export function silhouette(figure: BodyFigure, { joints }: Pose): Ball[] {
  const { crown, shoulder, elbow, wrist, fingers, hip, knee, ankle } = RIGS[figure].left
  const balls: Ball[] = []
  const put = (joint: number, at: Point3, radius: number) => balls.push({ at: moved(joints[joint] ?? HOME, at), radius, far: joint >= 27 + 7 && joint <= 40 })
  const limb = (joint: number, side: 1 | -1, from: Point3, to: Point3, [thick, thin]: readonly [number, number]) => {
    for (let step = 0; step <= 4; step += 1) {
      const [x, y, z] = add(from, times(minus(to, from), step / 4))
      put(joint, [x * side, y, z], thick + ((thin - thick) * step) / 4)
    }
  }
  put(12, [0, crown[1] - 0.1, 0.015], 0.1)
  put(12, [0, crown[1] - 0.17, 0.05], 0.075)
  put(12, [0, crown[1] - 0.16, 0.1], 0.045)
  if (figure === 'female') put(12, [0, crown[1] - 0.12, -0.12], 0.045)
  RIGS[figure].spine.forEach((at, rung) => {
    if (rung > RIBS) put(rung, at, 0.06)
    else for (const side of [-1, 1]) put(rung, [side * shoulder[0] * 0.5, at[1], at[2]], 0.1)
  })
  for (const [side, arm, leg] of [[1, 13, 41], [-1, 27, 48]] as const) {
    limb(arm + 5, side, shoulder, elbow, [0.055, 0.042])
    limb(arm + 9, side, elbow, wrist, [0.042, 0.03])
    limb(arm + 13, side, wrist, fingers, [0.04, 0.045])
    limb(leg + 2, side, hip, knee, [0.095, 0.06])
    limb(leg + 4, side, knee, ankle, [0.06, 0.04])
    limb(leg + 6, side, [ankle[0], 0.035, ankle[2] - 0.02], [ankle[0], 0.02, ankle[2] + 0.17], [0.035, 0.025])
  }
  return balls
}
