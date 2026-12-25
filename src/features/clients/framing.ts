import type { AreaKey, BodyFigure } from '@/domain/care'
import { anchorFor, type FigureFace } from '@/features/body/anchors'

/** The side of the body that carries the strongest point; a point on the edge shows from both, so the next one decides. */
export function strongestFace(figure: BodyFigure, points: ReadonlyArray<{ readonly area: AreaKey; readonly pain: number }>): FigureFace {
  const surfaces = [...points].sort((a, b) => b.pain - a.pain).map((point) => anchorFor(figure, point.area)?.surface)
  return surfaces.find((surface) => surface === 'front' || surface === 'back') === 'back' ? 'back' : 'front'
}

const CLOSE = 1.55

/**
 * How far to step in (in heights of the frame) and which height of the figure to centre on, 0 the crown and 1 the
 * soles. Areas far apart need the whole body.
 */
export function framing(places: readonly number[]): { readonly zoom: number; readonly middle: number } {
  const top = Math.min(...places)
  const bottom = Math.max(...places)
  if (!places.length || bottom - top > 0.4) return { zoom: 1, middle: 0.5 }
  return { zoom: CLOSE, middle: (top + bottom) / 2 }
}
