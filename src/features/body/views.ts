import { useEffect, useState } from 'react'
import type { BodyFigure } from '@/domain/care'
import { isBodyViews, type BodyViews } from './projection'

const loading = new Map<BodyFigure, Promise<BodyViews | null>>()

/** Where a figure's pictures live: `front.webp`, `back.webp` for the app, `front.png`, `back.png` for paper. */
export const bodyPicture = (figure: BodyFigure, file: string) => `${import.meta.env.BASE_URL}body/${figure}/${file}`

/** The orthographic frames of a figure's pictures, loaded once and shared. */
export function loadBodyViews(figure: BodyFigure): Promise<BodyViews | null> {
  const known = loading.get(figure)
  if (known) return known
  const request = fetch(bodyPicture(figure, 'views.json'))
    .then((response) => (response.ok ? response.json() : null))
    .then((value: unknown) => (isBodyViews(value) ? value : null))
    .catch(() => null)
    .then((value) => {
      // A failed load is tried again the next time a figure is shown.
      if (!value) loading.delete(figure)
      return value
    })
  loading.set(figure, request)
  return request
}

export function useBodyViews(figure: BodyFigure): BodyViews | null {
  const [loaded, setLoaded] = useState<{ figure: BodyFigure; views: BodyViews | null } | null>(null)
  useEffect(() => {
    let active = true
    void loadBodyViews(figure).then((views) => active && setLoaded({ figure, views }))
    return () => {
      active = false
    }
  }, [figure])
  return loaded?.figure === figure ? loaded.views : null
}
