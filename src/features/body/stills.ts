import type { AnatomicalSide, BodyFigure, RomMovement } from '@/domain/care'
import { LIMITS } from './pose'
import { bodyPicture } from './views'

/** Every still shows the same part of the picture's plane, in metres (see camera.ts); a right side is framed the other way round. */
export const STILL_FRAME: Record<RomMovement, { left: number; right: number; bottom: number; top: number }> = {
  trunk_flexion: { left: -0.42, right: 0.98, bottom: -0.86, top: 0.94 },
  neck_rotation: { left: -0.42, right: 0.42, bottom: -0.3, top: 0.32 },
  shoulder_abduction: { left: -0.4, right: 0.92, bottom: -0.72, top: 0.92 },
  shoulder_flexion: { left: -0.86, right: 0.42, bottom: -0.72, top: 0.92 },
  shoulder_external_rotation: { left: -0.4, right: 0.74, bottom: -0.44, top: 0.56 },
}
/** Degrees between two stills. */
export const STILL_STEP = 10
/** Pixels per metre. */
export const STILL_SCALE = 420

/** The ready-made picture of a movement nearest to an angle, drawn by scripts/body/render_moves.mjs. */
export function movementStill(figure: BodyFigure, movement: RomMovement, side: AnatomicalSide, degrees: number) {
  const nearest = Math.round(Math.min(LIMITS[movement], degrees) / STILL_STEP) * STILL_STEP
  const { left, right, ...upright } = STILL_FRAME[movement]
  const name = side === 'centre' ? movement : `${movement}-${side}`
  return { src: bodyPicture(figure, `move/${name}-${String(Math.min(nearest, Math.floor(LIMITS[movement] / STILL_STEP) * STILL_STEP))}.webp`), ...(side === 'right' ? { left: -right, right: -left } : { left, right }), ...upright }
}
