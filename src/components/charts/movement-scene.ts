import type { AnatomicalSide, BodyFigure, RomMovement } from '@/domain/care'
import { cameraFor, seen, type Camera } from '@/features/body/camera'
import { arcRadius, clampDegrees, direction, poseBody, silhouette } from '@/features/body/pose'
import { add, times, type Point3 } from '@/features/body/solid'
import { textWidth } from './text'

/** Where everything in a movement picture stands: worked out from the posed body itself, so nothing touches by accident. */

export type Spot = readonly [x: number, y: number]
type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Disc = readonly [x: number, y: number, radius: number]
type Corner = 'left' | 'right'
export type Mark = {
  readonly key: 'first' | 'typical'
  readonly text: string
  /** The words and the room they take. */
  readonly box: Box
  /** The exact angle on the arc. */
  readonly at: Spot
  /** Leads from there to the words, when they had to step aside. */
  readonly line: readonly Spot[]
}
export type MovementScene = {
  /** The part of the body's plane that the picture shows, in metres (see camera.ts). */
  readonly window: { readonly left: number; readonly right: number; readonly bottom: number; readonly top: number }
  /** The upper corner that stays free of the body all the way. */
  readonly corner: Corner
  /** The side on which the resting arm runs out of the picture. */
  readonly cut: Corner | undefined
  readonly marks: readonly Mark[]
  /** Everything that moves with the angle, in pixels. The marks travel with the joint: `drift` is how far. */
  readonly at: (degrees: number) => {
    readonly joint: Spot
    readonly light: Spot
    readonly drift: Spot
    /** The arc between two angles, `by` pixels outside its own line. */
    readonly arc: (from: number, to: number, by?: number) => Spot[]
  }
  readonly radius: number
  /** How flat the arc's circle lies in the picture: 1 is seen face on. */
  readonly flat: number
  /** The height the figure stands on, or null when it is cropped. */
  readonly ground: number | null
}

/** Metres above the floor at which a cropped figure has faded out, and where it starts to. */
const CROP: Record<RomMovement, readonly [gone: number, fading: number] | null> = {
  trunk_flexion: null,
  neck_rotation: [1.19, 1.37],
  shoulder_abduction: [0.6, 0.8],
  shoulder_flexion: [0.6, 0.8],
  shoulder_external_rotation: [0.78, 0.92],
}
export const LABEL = 15
/** Pixels: from the arc to its words, between two things that may not touch, and to the edge of the picture. */
const AWAY = 12
const GAP = 6
const EDGE = 3
const BAND = 8
const LIGHT = 11
/** Words and their lines keep this much further from the body, where there is plenty of room. */
const SKIN = 6
/** Numbers read best where the title is: the other corner has to make the figure this much larger to be worth it. */
const WORTH = 1.2

/** With little room a line to the words may cross the arc; with none, words stand on the body: they carry a dark outline. */
type Room = 'plenty' | 'little' | 'none'

const overlap = (a: Box, b: Box, gap: number) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap
// Asked a few hundred thousand times before a card shows, so it does without square roots and lists.
function touches(box: Box, disc: readonly number[], gap: number): boolean {
  const x = disc[0] ?? 0
  const y = disc[1] ?? 0
  const r = disc[2] ?? 0
  const dx = x < box.x ? box.x - x : x > box.x + box.w ? x - box.x - box.w : 0
  const dy = y < box.y ? box.y - y : y > box.y + box.h ? y - box.y - box.h : 0
  return dx * dx + dy * dy < (r + gap) ** 2
}

export function composeMovement({
  figure,
  movement,
  side,
  latest,
  first,
  typical,
  width,
  height,
  number,
}: {
  figure: BodyFigure
  movement: RomMovement
  side: AnatomicalSide
  latest: number
  first?: number | undefined
  typical: number
  width: number
  height: number
  /** Pixels the large number takes up. */
  number: { readonly width: number; readonly height: number }
}): MovementScene {
  const camera = cameraFor(movement, side)
  const radius = arcRadius(figure, movement)
  const start = clampDegrees(movement, first ?? 0)
  const end = clampDegrees(movement, latest)
  const reach = Math.max(clampDegrees(movement, typical), end, start)
  const crop = CROP[movement]
  const floor = crop ? crop[0] : -1

  // The body on its way, as balls; the last pose is the one that stays.
  const poses = Array.from({ length: 7 }, (_, i) => poseBody(figure, movement, start + ((end - start) * i) / 6))
  const bodies = poses.map((pose) =>
    silhouette(figure, pose)
      .filter(({ at }) => at[1] > floor)
      .map(({ at, radius: size, far }) => ({ ...seen(camera, at), size, far, solid: !crop || at[1] > crop[1] })),
  )
  const balls = bodies.flat()
  const settled = poses.at(-1)?.pivot ?? camera.centre
  const line = poses.flatMap(({ pivot }) => Array.from({ length: 19 }, (_, i) => on(camera, pivot, movement, radius, (reach * i) / 18)))
  const across = (shown: typeof balls) => ({
    left: Math.min(...shown.map(({ x, size }) => x - size), ...line.map(({ x }) => x)),
    right: Math.max(...shown.map(({ x, size }) => x + size), ...line.map(({ x }) => x)),
  })
  const whole = across(balls)
  // Where the picture is narrow, the arm that only hangs there may run out of it.
  const least = crop ? across(balls.filter(({ far }) => !far)) : whole
  const bounds = {
    ...least,
    bottom: crop ? seen(camera, [0, crop[0], 0]).y : -camera.centre[1] - 0.05,
    top: Math.max(...balls.map(({ y, size }) => y + size), ...line.map(({ y }) => y)),
  }
  const wanted = [
    { key: 'typical' as const, text: `Typical ${typical}°`, degrees: clampDegrees(movement, typical) },
    ...(first !== undefined && first !== latest ? [{ key: 'first' as const, text: `First ${first}°`, degrees: start }] : []),
  ].map((mark) => ({ ...mark, w: Math.ceil(textWidth(mark.text, LABEL)) + 2, h: LABEL + 3 }))

  /** The picture at a scale, with the figure as far to one side as `shift` (0 left, 1 right) says; null if anything touches. */
  const attempt = (scale: number, shift: number, corner: Corner, room: Room) => {
    const { left, right } = (whole.right - whole.left) * scale <= width - 2 * EDGE ? whole : least
    const spare = width - 2 * EDGE - (right - left) * scale
    if (spare < 0) return null
    const x0 = EDGE + spare * shift - left * scale
    const y0 = height + bounds.bottom * scale
    const px = ({ x, y }: { x: number; y: number }): Spot => [x0 + x * scale, y0 - y * scale]
    const disc = ({ x, y, size }: { x: number; y: number; size: number }): Disc => [...px({ x, y }), size * scale]
    if (px({ x: 0, y: bounds.top })[1] < EDGE) return null
    const plate: Box = { x: corner === 'left' ? 0 : width - number.width, y: 0, w: number.width, h: number.height }
    if (balls.some((ball) => touches(plate, disc(ball), GAP)) || line.some((point) => touches(plate, [...px(point), BAND], 0))) return null
    const still = room !== 'none' ? (bodies.at(-1) ?? []).filter(({ solid }) => solid).map((ball): Disc => [...px(ball), ball.size * scale + (room === 'plenty' ? SKIN : 0)]) : []
    const point = (degrees: number, by: number) => px(on(camera, settled, movement, radius + by / scale, degrees))
    const arc = line.slice(-19).map((at): Disc => [...px(at), 2])
    const marks = placeMarks(point, wanted, plate, [...still, [...point(end, 0), LIGHT]], arc, room === 'plenty', width, height)
    return marks && { scale, px, marks, corner }
  }

  // The largest figure that leaves everything clear, as near to the middle as it can stand.
  const largest = Math.min((width - 2 * EDGE) / (bounds.right - bounds.left), (height - EDGE) / (bounds.top - bounds.bottom))
  const best = (corner: Corner, room: Room, from = 1, step = 0.06): ReturnType<typeof attempt> => {
    for (let share = from; share > (room === 'none' ? 0.3 : 0.64); share -= step) {
      for (const shift of [0.5, 0.65, 0.35, 0.85, 0.15, 1, 0]) {
        const found = attempt(largest * share, shift, corner, room)
        // Between this size and the last one tried there may be a slightly larger one.
        if (found) return step > 0.02 && share < from ? best(corner, room, share + 0.04, 0.02) : found
      }
    }
    return null
  }
  const composed = (room: Room) => {
    const left = best('left', room)
    const right = left && left.scale * WORTH > largest ? null : best('right', room)
    return right && right.scale > (left?.scale ?? 0) * WORTH ? right : left
  }
  // Before anything is measured there may be no room at all.
  const small = largest * 0.6
  const bare = { scale: small, marks: [], corner: 'left' as const, px: ({ x, y }: { x: number; y: number }): Spot => [width / 2 + (x - (bounds.left + bounds.right) / 2) * small, height + (bounds.bottom - y) * small] }
  const { scale, px, marks, corner } = composed('plenty') ?? composed('little') ?? composed('none') ?? bare

  const [ox, oy] = px({ x: 0, y: 0 })
  const cut = ox + whole.left * scale < 0 ? 'left' : ox + whole.right * scale > width ? 'right' : undefined
  const joint = px(seen(camera, settled))
  return {
    window: { left: -ox / scale, right: (width - ox) / scale, top: oy / scale, bottom: (oy - height) / scale },
    corner,
    cut,
    marks,
    radius: radius * scale,
    flat: Math.abs(camera.turn[1][2]) || 1,
    ground: crop ? null : px({ x: 0, y: -camera.centre[1] })[1],
    at(degrees) {
      const { pivot, along } = poseBody(figure, movement, degrees)
      const here = px(seen(camera, pivot))
      return {
        joint: here,
        light: px(seen(camera, add(pivot, times(along, radius)))),
        drift: [here[0] - joint[0], here[1] - joint[1]],
        arc: (from, to, by = 0) => {
          const steps = Math.max(1, Math.ceil(Math.abs(to - from) / 3))
          return Array.from({ length: steps + 1 }, (_, i) => px(on(camera, pivot, movement, radius + by / scale, from + ((to - from) * i) / steps)))
        },
      }
    },
  }
}

const on = (camera: Camera, pivot: Point3, movement: RomMovement, radius: number, degrees: number) => seen(camera, add(pivot, times(direction(movement, degrees), radius)))

type Wanted = { key: 'first' | 'typical'; text: string; degrees: number; w: number; h: number }

/** Ways to step aside, the nearest first: turned away from straight outwards, and further out. */
const STEPS = [0, 6, 12, 20, 30, 42, 56, 74]
  .flatMap((out) => [0, 20, -20, 40, -40, 60, -60, 80, -80, 105, -105].map((turn) => ({ out, turn, cost: out + Math.abs(turn) * 0.3 })))
  // Inside the arc, where there is room between it and the body.
  .concat([180, 160, -160, 140, -140].map((turn) => ({ out: 0, turn, cost: turn === 180 ? 18 : 22 })))
  .toSorted((a, b) => a.cost - b.cost)

/**
 * Sets each mark's words just outside the arc at its angle. Words that would touch each other, the number, the light or
 * the body step aside; a thin line then leads to them, clear of the same things. Null when there is no room.
 */
function placeMarks(point: (degrees: number, by: number) => Spot, wanted: readonly Wanted[], plate: Box, body: readonly Disc[], arc: readonly Disc[], tidy: boolean, width: number, height: number): Mark[] | null {
  const taboo = [...body, ...arc, ...wanted.map(({ degrees }): Disc => [...point(degrees, 0), 5])]
  const place = ({ key, text, degrees, w, h }: Wanted, taken: readonly Mark[]): (Mark & { cost: number }) | null => {
    const [at, tip] = [point(degrees, 0), point(degrees, AWAY)]
    const outwards = Math.atan2(tip[1] - at[1], tip[0] - at[0])
    let best: (Mark & { cost: number }) | null = null
    for (const { out, turn, cost: start } of STEPS) {
      if (best && best.cost <= start) break
      const heading = outwards + (turn * Math.PI) / 180
      const [nx, ny] = [Math.cos(heading), Math.sin(heading)]
      const [cx, cy] = [at[0] + nx * (AWAY + w / 2 + out), at[1] + ny * (AWAY + h / 2 + out)]
      // At the edge of the picture words slide inwards along it.
      const box = { x: Math.min(Math.max(cx - w / 2, EDGE), width - EDGE - w), y: Math.max(cy - h / 2, 0), w, h }
      if (box.y + h > height - 2 || overlap(box, plate, GAP)) continue
      if (taken.some((other) => overlap(box, other.box, GAP) || other.line.some((spot) => touches(box, spot, 3))) || taboo.some((disc) => touches(box, disc, 4))) continue
      const near: Spot = [Math.min(Math.max(at[0], box.x + 6), box.x + w - 6), Math.min(Math.max(at[1], box.y), box.y + h)]
      const gap = Math.hypot(near[0] - at[0], near[1] - at[1])
      const along = (pixels: number): Spot => [at[0] + ((near[0] - at[0]) * pixels) / gap, at[1] + ((near[1] - at[1]) * pixels) / gap]
      const line = gap > 20 ? Array.from({ length: 9 }, (_, i) => along(7 + ((gap - 10) * i) / 8)) : []
      const blocked = [plate, ...taken.map((other) => other.box)]
      if (line.some((spot) => blocked.some((other) => touches(other, spot, 3)) || body.some(([x, y, r]) => Math.hypot(spot[0] - x, spot[1] - y) < r))) continue
      if (tidy && line.slice(2).some((spot) => arc.some(([x, y]) => Math.hypot(spot[0] - x, spot[1] - y) < BAND))) continue
      const cost = start + (line.length ? 12 : 0)
      if (!best || cost < best.cost) best = { key, text, box, at, line, cost }
    }
    return best
  }
  const tries = [wanted, wanted.toReversed()].flatMap((order) => {
    const placed: Array<Mark & { cost: number }> = []
    for (const mark of order) {
      const found = place(mark, placed)
      if (!found) return []
      placed.push(found)
    }
    return [{ placed, cost: placed.reduce((sum, mark) => sum + mark.cost, 0) }]
  })
  return tries.toSorted((a, b) => a.cost - b.cost)[0]?.placed ?? null
}
