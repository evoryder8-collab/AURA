import { anatomicalLeftScreenDirection, type AreaKey, type BodyFigure, type TableRotation } from '@/domain/care'
import { anchorFor, anchorVisible, type FigureFace } from './anchors'
import type { Point } from './layout'

export type ViewFrame = { left: number; right: number; bottom: number; top: number }
export type BodyViews = {
  width: number
  height: number
  front: ViewFrame
  back: ViewFrame
  /** The figure's own width and height in metres, without the picture's margins. */
  size: { width: number; height: number }
}

const LEFT: Record<'right' | 'down' | 'left' | 'up', Point> = {
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  up: { x: 0, y: -1 },
}

const numbers = (item: unknown, keys: readonly string[]) =>
  typeof item === 'object' && item !== null && keys.every((key) => Number.isFinite((item as Record<string, unknown>)[key]))

export function isBodyViews(value: unknown): value is BodyViews {
  if (!numbers(value, ['width', 'height'])) return false
  const { front, back, size } = value as Record<string, unknown>
  const frame = ['left', 'right', 'bottom', 'top']
  return numbers(front, frame) && numbers(back, frame) && numbers(size, ['width', 'height'])
}

/** On-screen direction of the client's left, for the side letters. */
export const leftOnScreen = (face: FigureFace, rotation: TableRotation) =>
  LEFT[anatomicalLeftScreenDirection(face === 'front' ? 'face_up' : 'face_down', rotation)]

/** Pixels kept free on the stage: past the head, past the feet, and beside the hands. */
export type Room = { readonly head: number; readonly foot: number; readonly side: number }

type Size = { readonly width: number; readonly height: number }

/** Where the whole figure stands on a stage, for the live figure and its picture alike: pixels per metre and its middle. */
export function placeFigure(size: Size, stage: Size, rotation: TableRotation, room: Room) {
  const lying = rotation === 90 || rotation === 270
  const [along, across] = lying ? [stage.width, stage.height] : [stage.height, stage.width]
  const scale = Math.max(1, Math.min((along - room.head - room.foot) / size.height, (across - 2 * room.side) / size.width))
  const angle = (rotation * Math.PI) / 180
  const axis = { x: Math.sin(angle), y: -Math.cos(angle) }
  const shift = (room.foot - room.head) / 2
  return { scale, axis, centre: { x: stage.width / 2 + axis.x * shift, y: stage.height / 2 + axis.y * shift } }
}

/**
 * Where a figure's areas, and its still picture, stand on a stage. The live figure uses the same scale, so labels
 * and the picture shown before WebGL is ready (or without it) match it exactly.
 */
export function projectFigure(input: {
  figure: BodyFigure
  views: BodyViews
  face: FigureFace
  rotation: TableRotation
  width: number
  height: number
  room: Room
  areas: readonly AreaKey[]
}) {
  const { figure, views, face, rotation, width, height } = input
  const frame = views[face]
  const { scale, axis, centre } = placeFigure(views.size, input, rotation, input.room)
  const mirror = Math.sign(frame.right - frame.left)
  const angle = (rotation * Math.PI) / 180
  // Metres right of and below the figure's middle, as seen, then turned with the table.
  const place = (right: number, below: number): Point => ({
    x: centre.x + (right * Math.cos(angle) - below * Math.sin(angle)) * scale,
    y: centre.y + (right * Math.sin(angle) + below * Math.cos(angle)) * scale,
  })
  const middle = views.size.height / 2
  const markers = input.areas.flatMap((area) => {
    const anchor = anchorFor(figure, area)
    if (!anchor) return []
    return [{ area, ...place(anchor.position[0] * mirror, middle - anchor.position[1]), visible: anchorVisible(anchor, face) }]
  })
  const picture = place(((frame.left + frame.right) / 2) * mirror, middle - (frame.top + frame.bottom) / 2)
  return {
    markers,
    center: centre,
    axis,
    /** From the body's long axis to the outside of the hands, in pixels. */
    reach: (views.size.width * scale) / 2,
    width,
    height,
    leftDirection: leftOnScreen(face, rotation),
    image: {
      ...picture,
      width: Math.abs(frame.right - frame.left) * scale,
      height: (frame.top - frame.bottom) * scale,
      angle: rotation,
    },
  }
}
