import { useEffect, useState } from 'react'
import { z } from 'zod'
import type { AreaKey, BodyFigure } from '@/domain/care'
import { BODY_ANCHORS } from '@/features/body/anchors'
import { bodyPicture } from '@/features/body/views'
import type { BodyAssets, BodyFrame } from './geometry'

/**
 * The print figure: renders of the client's own figure (`public/body/<figure>/views.json`, `front.png`,
 * `back.png`) plus the same surface anchors the session screen uses. The views file is a build
 * asset, still checked here: a malformed one yields no figure, never a marker in the wrong place.
 */

/** Orthographic frame of one view: model x at the image's left and right edges, model y at its top and bottom. */
const frameSchema = z.object({ left: z.number(), right: z.number(), top: z.number(), bottom: z.number() })

const viewsSchema = z.object({
  width: z.number().positive(),
  height: z.number().positive(),
  front: frameSchema,
  back: frameSchema,
})

const anchorsOf = (figure: BodyFigure): ReadonlyMap<AreaKey, readonly [number, number]> =>
  new Map(BODY_ANCHORS[figure].map((anchor) => [anchor.area, [anchor.position[0], anchor.position[1]] as const]))

/** `resolveImage` turns `front.png` / `back.png` (beside views.json) into a URL or file path. */
export function parseBodyViews(figure: BodyFigure, views: unknown, resolveImage: (file: string) => string): BodyAssets | null {
  const parsed = viewsSchema.safeParse(views)
  if (!parsed.success) return null
  const { width, height } = parsed.data
  const frame = (view: 'front' | 'back'): BodyFrame | null => {
    const value = parsed.data[view]
    if (value.left === value.right || value.top <= value.bottom) return null
    return { src: resolveImage(`${view}.png`), width, height, ...value }
  }
  const front = frame('front')
  const back = frame('back')
  return front && back ? { views: { front, back }, anchors: anchorsOf(figure) } : null
}

/** Browser loader; absolute image URLs so the PDF renderer can fetch them too. */
export async function loadBodyAssets(figure: BodyFigure): Promise<BodyAssets | null> {
  const url = (file: string) => new URL(bodyPicture(figure, file), window.location.href).href
  try {
    const response = await fetch(url('views.json'))
    if (!response.ok) return null
    return parseBodyViews(figure, await response.json(), url)
  } catch {
    return null
  }
}

const loading = new Map<BodyFigure, Promise<BodyAssets | null>>()

/** A figure's print renders, loaded once per visit: `undefined` while loading, `null` when unavailable. */
export function useBodyAssets(figure: BodyFigure) {
  const [loaded, setLoaded] = useState<{ figure: BodyFigure; body: BodyAssets | null } | undefined>(undefined)
  useEffect(() => {
    let live = true
    const request = loading.get(figure) ?? loadBodyAssets(figure)
    loading.set(figure, request)
    void request.then((body) => live && setLoaded({ figure, body }))
    return () => {
      live = false
    }
  }, [figure])
  return loaded?.figure === figure ? loaded.body : undefined
}
