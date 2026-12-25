let canvas: OffscreenCanvasRenderingContext2D | null | undefined

/** The drawn width of a label, measured where the browser can, estimated generously where it can't (tests). */
export function textWidth(text: string, size: number, weight = 600) {
  if (canvas === undefined) canvas = typeof OffscreenCanvas === 'undefined' ? null : new OffscreenCanvas(1, 1).getContext('2d')
  if (!canvas) return text.length * size * 0.6
  canvas.font = `${weight} ${size}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
  return canvas.measureText(text).width
}

export type Label = { readonly key: string; readonly text: string; readonly x: number; readonly left: number; readonly width: number }

/** Dates in an even rhythm that ends on the latest: every one, every second, every third, whichever fits. A narrow chart gets the first and the latest. */
export function placeDates(dates: ReadonlyArray<{ key: string; text: string; x: number }>, room: number, narrow: boolean): Label[] {
  const last = dates.length - 1
  for (let step = narrow ? Math.max(1, last) : 1; step <= last; step += 1) {
    const wanted = dates.filter((_, index) => (last - index) % step === 0)
    const placed = placeLabels(wanted, room, 14, 10)
    if (placed.length === wanted.length) return placed
  }
  return placeLabels(dates.slice(-1), room)
}

/** Centres labels on their x, holds them inside the row, and drops any that would touch one placed before it. */
export function placeLabels(wanted: ReadonlyArray<{ key: string; text: string; x: number }>, room: number, size = 14, gap = 12): Label[] {
  const placed: Label[] = []
  for (const { key, text, x } of wanted) {
    const width = Math.ceil(textWidth(text, size)) + 2
    const left = Math.max(0, Math.min(room - width, x - width / 2))
    if (placed.some((other) => left < other.left + other.width + gap && other.left < left + width + gap)) continue
    placed.push({ key, text, x, left, width })
  }
  return placed
}
