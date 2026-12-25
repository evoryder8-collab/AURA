import { existsSync, readFileSync, statSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import type { AnatomicalSide, BodyFigure, RomMovement } from '@/domain/care'
import { cameraFor, seen } from './camera'
import { between, readHead } from './flesh'
import femaleJoints from './joints-female.json'
import maleJoints from './joints-male.json'
import { LIMITS, clampDegrees, direction, poseBody } from './pose'
import { about, dot, minus, moved, turned, type Point3 } from './solid'
import { STILL_STEP, movementStill } from './stills'

const FIGURES: BodyFigure[] = ['female', 'male']
const TYPICAL: Record<RomMovement, number> = { trunk_flexion: 60, neck_rotation: 80, shoulder_abduction: 180, shoulder_flexion: 180, shoulder_external_rotation: 90 }
const MOVEMENTS = Object.keys(TYPICAL) as RomMovement[]
const SHARES = [0, 0.25, 0.5, 0.75, 1, 1.1]
const JOINTS = { female: femaleJoints, male: maleJoints }
const HANDS = [22, 36]
const FEET = [47, 54]

const spot = (values: readonly number[]) => values as unknown as Point3
/** Degrees between two directions, seen along the axis the movement turns about. */
function apart(movement: RomMovement, a: Point3, b: Point3) {
  const across = movement === 'trunk_flexion' || movement === 'shoulder_flexion' ? 0 : movement === 'shoulder_abduction' ? 2 : 1
  const flat = (v: Point3) => v.map((value, axis) => (axis === across ? 0 : value)) as unknown as Point3
  const [p, q] = [flat(a), flat(b)]
  return (Math.acos(Math.min(1, dot(p, q) / Math.hypot(...p) / Math.hypot(...q))) * 180) / Math.PI
}

describe.each(FIGURES)('the %s figure in motion', (figure) => {
  const { spine, left } = JOINTS[figure]

  /** The direction of the part that moves, read off the posed bones themselves. */
  const bone = (movement: RomMovement, degrees: number): Point3 => {
    const { joints } = poseBody(figure, movement, degrees)
    const at = (joint: number, point: readonly number[]) => moved(joints[joint]!, spot(point))
    if (movement === 'trunk_flexion') return minus(at(7, [0, spine[7]![1]!, left.hip[2]!]), at(0, [0, left.hip[1]!, left.hip[2]!]))
    if (movement === 'neck_rotation') return turned(joints[12]!.turn, [0, 0, 1])
    if (movement === 'shoulder_external_rotation') return minus(at(22, left.wrist), at(22, left.elbow))
    return minus(at(22, left.wrist), at(18, left.shoulder))
  }

  it.each(MOVEMENTS)('bends to the measured angle: %s', (movement) => {
    for (const share of SHARES) {
      const degrees = TYPICAL[movement] * share
      // A hanging arm rests against the body: below 18 degrees sideways it cannot come closer.
      const nearest = movement === 'shoulder_abduction' && degrees < 18 ? 10 : 2
      expect(apart(movement, bone(movement, degrees), direction(movement, degrees)), `${degrees} degrees`).toBeLessThan(nearest)
      expect(apart(movement, poseBody(figure, movement, degrees).along, direction(movement, degrees)), `${degrees} degrees`).toBeLessThan(nearest)
    }
  })

  it.each(MOVEMENTS)('keeps still what does not move: %s', (movement) => {
    const { joints } = poseBody(figure, movement, TYPICAL[movement])
    for (const foot of FEET) expect(moved(joints[foot]!, spot(left.ankle))).toEqual(spot(left.ankle).map((value) => expect.closeTo(value, 6)))
    if (movement === 'trunk_flexion') return
    const other = spot([-left.wrist[0]!, left.wrist[1]!, left.wrist[2]!])
    expect(moved(joints[HANDS[1]!]!, other)).toEqual(other.map((value) => expect.closeTo(value, 6)))
  })

  it('raises the arm in even steps through half a turn, never the short way back', () => {
    // The rungs between shoulder blade and upper arm share the swing; read backwards past 180 degrees they would twist the shoulder.
    const middle = (degrees: number) => poseBody(figure, 'shoulder_flexion', degrees).joints[16]!.turn
    for (let degrees = 150; degrees < 200; degrees += 5) {
      const [from, to] = [middle(degrees), middle(degrees + 5)]
      const cosine = (from.flat().reduce((sum, value, index) => sum + value * to.flat()[index]!, 0) - 1) / 2
      expect((Math.acos(Math.min(1, cosine)) * 180) / Math.PI).toBeLessThan(6)
    }
  })

  it('bends the elbow to a right angle before the arm turns out', () => {
    const { joints } = poseBody(figure, 'shoulder_external_rotation', 45)
    const elbow = moved(joints[22]!, spot(left.elbow))
    expect(Math.abs(minus(moved(joints[22]!, spot(left.wrist)), elbow)[1])).toBeLessThan(0.005)
    expect(elbow[1]).toBeLessThan(left.shoulder[1]! - 0.15)
  })

  it('stops where a body stops', () => {
    for (const movement of MOVEMENTS) {
      expect(poseBody(figure, movement, 400)).toEqual(poseBody(figure, movement, LIMITS[movement]))
      expect(poseBody(figure, movement, -20)).toEqual(poseBody(figure, movement, 0))
      expect(clampDegrees(movement, TYPICAL[movement] * 1.1)).toBe(TYPICAL[movement] * 1.1)
    }
  })

  it('has a movement file that was made for its model, up to the last angle', () => {
    const model = `public/models/body-${figure}.glb`
    const file = gunzipSync(readFileSync(`public/models/move-${figure}.bin`))
    const { head } = readHead(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
    const glb = readFileSync(model)
    const { meshes, accessors } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { meshes: Array<{ primitives: Array<{ attributes: { POSITION: number } }> }>; accessors: Array<{ count: number }> }
    expect(head.body).toBe(statSync(model).size)
    expect(head.vertices).toBe(accessors[meshes[0]!.primitives[0]!.attributes.POSITION]!.count)
    expect(head.joints).toBe(poseBody(figure, 'neck_rotation', 0).joints.length)
    for (const movement of MOVEMENTS) expect(head.keys[movement].angles.at(-1)).toBe(LIMITS[movement])
    expect(statSync(`public/models/move-${figure}.bin`).size).toBeLessThan(600_000)
  })

  it('has a still picture for every angle that can be asked for', () => {
    for (const movement of MOVEMENTS) {
      for (const side of (movement === 'trunk_flexion' ? ['centre'] : ['left', 'right']) as AnatomicalSide[]) {
        for (let degrees = 0; degrees <= LIMITS[movement] + 40; degrees += STILL_STEP / 2) {
          const { src } = movementStill(figure, movement, side, degrees)
          expect(existsSync(`public/${src.slice(src.indexOf('body/'))}`), src).toBe(true)
        }
      }
    }
  })
})

it('shows the person’s own left on the right of a picture from the front, and the two sides as mirror images', () => {
  for (const movement of ['neck_rotation', 'shoulder_abduction', 'shoulder_external_rotation'] as const) {
    const tip = direction(movement, 60)
    const [left, right] = (['left', 'right'] as const).map((side) => seen({ ...cameraFor(movement, side), centre: [0, 0, 0] }, tip))
    expect(left!.x).toBeGreaterThan(0.1)
    expect(right!.x).toBeCloseTo(-left!.x)
    expect(right!.y).toBeCloseTo(left!.y)
  }
  // An arm lifted forward is watched from its own side, so the person looks away from it to the left or the right.
  expect(seen(cameraFor('shoulder_flexion', 'left'), [0, 1.2, 1]).x).toBeLessThan(0)
  expect(seen(cameraFor('shoulder_flexion', 'right'), [0, 1.2, 1]).x).toBeGreaterThan(0)
})

it('blends the two settled shapes on either side of an angle', () => {
  const angles = [40, 80, 110]
  expect(between(angles, 0)).toEqual({ segment: 0, shares: [0, 0] })
  expect(between(angles, 20)).toEqual({ segment: 0, shares: [0.5, 0] })
  expect(between(angles, 60)).toEqual({ segment: 0, shares: [0.5, 0.5] })
  expect(between(angles, 110)).toEqual({ segment: 1, shares: [0, 1] })
})

it('turns to the left with a positive angle', () => {
  expect(turned(about([0, 1, 0], 90), [0, 0, 1])[0]).toBeCloseTo(1)
})
