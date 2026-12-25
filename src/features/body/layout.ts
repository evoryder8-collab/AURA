export type Point = { readonly x: number; readonly y: number }

/** Breathing room between a measured label and the stage edge, in px. */
const EDGE = 6
/** A marker dot's radius plus breathing room: how far a label's edge stays from its own marker, in px. */
const CLEAR = 16

type Sizes = Readonly<Record<string, { readonly width: number; readonly height: number }>>

export type PlacedLabel = {
  readonly id: string
  readonly marker: Point
  readonly label: Point
  /** Which side of the body's long axis the label sits on. */
  readonly side: 1 | -1
}

/**
 * Places marker labels outside the figure, on whichever side of the body's long axis the
 * marker lies, then spreads labels along that axis so none overlap. Works for any table
 * rotation because it only uses the on-screen head direction. On a stage too narrow to hold a
 * label beside its marker (a phone), the label sits just past the marker, towards the feet, so
 * it never hides the point it names.
 */
export function layoutLabels(input: {
  readonly markers: ReadonlyArray<{ id: string; x: number; y: number }>
  readonly center: Point
  /** Unit vector pointing from the feet to the head, in screen space. */
  readonly axis: Point
  /** Distance from the long axis to the label centres, in px. */
  readonly offset: number
  /** Minimum distance between neighbouring label centres along the axis, in px. */
  readonly gap: number
  /** `marginX` and `marginY` are half a label's width and height plus breathing room. */
  readonly bounds: { readonly width: number; readonly height: number; readonly marginX: number; readonly marginY: number }
  /** Measured label sizes by id. A measured label is kept fully inside the stage by its own size, not the margin guess. */
  readonly sizes?: Sizes
}): PlacedLabel[] {
  const { center, axis, offset, gap, bounds } = input
  const perp: Point = { x: -axis.y, y: axis.x }
  const projected = input.markers.map((marker) => {
    const dx = marker.x - center.x
    const dy = marker.y - center.y
    return { marker, along: dx * axis.x + dy * axis.y, across: dx * perp.x + dy * perp.y }
  })
  const counts = { 1: 0, [-1]: 0 } as Record<1 | -1, number>
  const withSide = projected
    .sort((a, b) => Math.abs(b.across) - Math.abs(a.across))
    .map((item) => {
      let side: 1 | -1 = item.across >= 0 ? 1 : -1
      // Markers on the midline go to the emptier side.
      if (Math.abs(item.across) < 6) side = counts[1] <= counts[-1] ? 1 : -1
      counts[side] += 1
      return { ...item, side }
    })

  const placed: PlacedLabel[] = []
  for (const side of [1, -1] as const) {
    const group = withSide.filter((item) => item.side === side).sort((a, b) => a.along - b.along)
    // The stretch of the axis a label centre may occupy without leaving the stage.
    const horizontal = Math.abs(axis.x) >= Math.abs(axis.y)
    const [low, high] = horizontal
      ? [(bounds.marginX - center.x) / axis.x, (bounds.width - bounds.marginX - center.x) / axis.x]
      : [(bounds.marginY - center.y) / axis.y, (bounds.height - bounds.marginY - center.y) / axis.y]
    const minAlong = Math.min(low, high)
    const maxAlong = Math.max(low, high)
    const positions = group.map((item) => {
      const size = input.sizes?.[item.marker.id]
      if (!size) return item.along
      // Across the body, the label centre lands where the stage edge lets it. With the label that close, it would cover its marker.
      const [span, across, reach, markerAcross] = horizontal
        ? [bounds.height, center.y + perp.y * offset * side, size.height / 2, item.marker.y]
        : [bounds.width, center.x + perp.x * offset * side, size.width / 2, item.marker.x]
      const half = Math.min(span / 2, reach + EDGE)
      const kept = Math.min(span - half, Math.max(half, across))
      if (Math.abs(markerAcross - kept) >= reach + CLEAR) return item.along
      const step = (horizontal ? size.width : size.height) / 2 + CLEAR
      return item.along - step >= minAlong ? item.along - step : item.along + step
    })
    for (let pass = 0; pass < 32; pass += 1) {
      for (let index = 1; index < positions.length; index += 1) {
        const previous = positions[index - 1] as number
        const current = positions[index] as number
        if (current - previous < gap) {
          const push = (gap - (current - previous)) / 2
          positions[index - 1] = previous - push
          positions[index] = current + push
        }
      }
      for (let index = 0; index < positions.length; index += 1) {
        positions[index] = Math.min(maxAlong, Math.max(minAlong, positions[index] as number))
      }
    }
    group.forEach((item, index) => {
      const along = positions[index] ?? item.along
      const x = center.x + axis.x * along + perp.x * offset * side
      const y = center.y + axis.y * along + perp.y * offset * side
      const size = input.sizes?.[item.marker.id]
      const halfX = size ? Math.min(bounds.width / 2, size.width / 2 + EDGE) : bounds.marginX
      const halfY = size ? Math.min(bounds.height / 2, size.height / 2 + EDGE) : bounds.marginY
      placed.push({
        id: item.marker.id,
        marker: { x: item.marker.x, y: item.marker.y },
        label: {
          x: Math.min(bounds.width - halfX, Math.max(halfX, x)),
          y: Math.min(bounds.height - halfY, Math.max(halfY, y)),
        },
        side,
      })
    })
  }
  return placed
}

/** True when a label would lie over another label or over another area's point: a phone, or many areas close together. */
export function labelsCollide(placed: readonly PlacedLabel[], sizes: Sizes): boolean {
  return placed.some((item) => {
    const size = sizes[item.id]
    if (!size) return false
    const over = (at: Point, width: number, height: number) =>
      Math.abs(at.x - item.label.x) < (size.width + width) / 2 && Math.abs(at.y - item.label.y) < (size.height + height) / 2
    return placed.some((other) => {
      const { width, height } = sizes[other.id] ?? { width: 0, height: 0 }
      return other !== item && (over(other.marker, 0, 0) || over(other.label, width, height))
    })
  })
}

/** Moves score discs that would touch just far enough apart, along the line between them, so both numbers stay readable. */
export function easeApart(points: readonly Point[], distance: number): Point[] {
  const at = points.map(({ x, y }) => ({ x, y }))
  for (let pass = 0; pass < 24; pass += 1) {
    at.forEach((a, index) => {
      for (const b of at.slice(index + 1)) {
        const dx = b.x - a.x
        const dy = b.y - a.y
        const apart = Math.hypot(dx, dy)
        if (apart >= distance) continue
        const push = (distance - apart) / 2
        // Two points on the same spot part sideways.
        const [ux, uy] = apart > 0.01 ? [dx / apart, dy / apart] : [1, 0]
        a.x -= ux * push
        a.y -= uy * push
        b.x += ux * push
        b.y += uy * push
      }
    })
  }
  return at
}

/**
 * Slides a side letter (L or R) along the body to the nearest spot on the stage that no label covers.
 * Unchanged when nothing covers it, or when there is nowhere clear to go.
 */
export function clearOfLabels(
  point: Point,
  axis: Point,
  labels: ReadonlyArray<Point & { readonly width: number; readonly height: number }>,
  bounds: { readonly width: number; readonly height: number },
): Point {
  const covered = (at: Point) =>
    labels.some((label) => Math.abs(at.x - label.x) < label.width / 2 + CLEAR && Math.abs(at.y - label.y) < label.height / 2 + CLEAR)
  if (!covered(point)) return point
  // On a very small stage the letter can start closer to the edge than any spot it may slide to.
  const from = { x: Math.min(bounds.width - CLEAR, Math.max(CLEAR, point.x)), y: Math.min(bounds.height - CLEAR, Math.max(CLEAR, point.y)) }
  for (let step = 4; step <= Math.max(bounds.width, bounds.height); step += 4) {
    // Towards the head first: a label with no room beside its marker already sits towards the feet.
    for (const way of [1, -1]) {
      const at = { x: from.x + axis.x * step * way, y: from.y + axis.y * step * way }
      const onStage = at.x >= CLEAR && at.x <= bounds.width - CLEAR && at.y >= CLEAR && at.y <= bounds.height - CLEAR
      if (onStage && !covered(at)) return at
    }
  }
  return point
}
