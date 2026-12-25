import type { AnatomicalSide, RomMovement } from '@/domain/care'
import { about, after, minus, turned, type Point3, type Turn } from './solid'

/** Where each movement is watched from. The picture is measured in metres on a plane through `centre`. */
export type Camera = {
  /** Turns the body towards the viewer; the figure's right side is its left one, mirrored. */
  readonly turn: Turn
  /** Turns the lamps, which hang over the figure however high the viewer stands. */
  readonly lamps: Turn
  readonly mirrored: boolean
  readonly centre: Point3
  /** Metres from the viewer to the centre. */
  readonly distance: number
}

const DISTANCE = 5.2
const MIRROR: Turn = [
  [-1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]
const tilt = (down: number) => about([1, 0, 0], down)

/** Degrees the viewer has walked round the figure, and how far above it they look down from. */
const VIEWS: Record<RomMovement, { round: number; above: number; centre: Point3 }> = {
  trunk_flexion: { round: 84, above: 0, centre: [0, 0.8, 0] },
  neck_rotation: { round: 0, above: 28, centre: [0, 1.4, 0] },
  shoulder_abduction: { round: 0, above: 0, centre: [0, 1.2, 0] },
  shoulder_flexion: { round: -84, above: 0, centre: [0, 1.2, 0] },
  shoulder_external_rotation: { round: 0, above: 28, centre: [0, 1.15, 0] },
}

export function cameraFor(movement: RomMovement, side: AnatomicalSide): Camera {
  const { round, above, centre } = VIEWS[movement]
  const mirrored = side === 'right'
  const turn = after(tilt(above), about([0, 1, 0], round))
  return { turn: mirrored ? after(MIRROR, turn) : turn, lamps: tilt(above), mirrored, centre, distance: DISTANCE }
}

/** A point of the posed body on the picture, in metres right of and above its centre; `near` grows towards the viewer. */
export function seen({ turn, centre, distance }: Camera, point: Point3) {
  const [x, y, z] = turned(turn, minus(point, centre))
  const scale = distance / (distance - z)
  return { x: x * scale, y: y * scale, near: z }
}
