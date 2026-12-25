import { describe, expect, it } from 'vitest'
import { clearOfLabels, easeApart, labelsCollide, layoutLabels, type PlacedLabel, type Point } from './layout'

describe('body label layout', () => {
  const bounds = { width: 800, height: 600, marginX: 60, marginY: 30 }

  it('puts labels beside the side of the body their marker is on, without overlaps', () => {
    const placed = layoutLabels({
      markers: [
        { id: 'a', x: 430, y: 200 },
        { id: 'b', x: 432, y: 205 },
        { id: 'c', x: 360, y: 450 },
      ],
      center: { x: 400, y: 300 },
      axis: { x: 0, y: -1 },
      offset: 200,
      gap: 60,
      bounds,
    })
    const a = placed.find((item) => item.id === 'a')
    const b = placed.find((item) => item.id === 'b')
    const c = placed.find((item) => item.id === 'c')
    expect(a?.label.x).toBeGreaterThan(400)
    expect(c?.label.x).toBeLessThan(400)
    expect(Math.abs((a?.label.y ?? 0) - (b?.label.y ?? 0))).toBeGreaterThanOrEqual(59.9)
  })

  it('keeps a long measured label fully inside a narrow phone stage', () => {
    // A 340px stage, as on a phone; "Right hand and wrist" measures 230px wide.
    const narrow = { width: 340, height: 420, marginX: 66, marginY: 34 }
    const input = {
      markers: [{ id: 'hand', x: 60, y: 230 }],
      center: { x: 170, y: 210 },
      axis: { x: 0, y: -1 },
      offset: 105,
      gap: 64,
      bounds: narrow,
    }
    const guessed = layoutLabels(input)[0]
    expect((guessed?.label.x ?? 0) - 115).toBeLessThan(0) // the margin guess alone lets it hang off the left edge
    const measured = layoutLabels({ ...input, sizes: { hand: { width: 230, height: 50 } } })[0]
    expect((measured?.label.x ?? 0) - 115).toBeGreaterThanOrEqual(6)
    expect((measured?.label.x ?? 0) + 115).toBeLessThanOrEqual(340 - 6)
  })

  it('centres a label wider than the stage instead of pushing it off one side', () => {
    const placed = layoutLabels({
      markers: [{ id: 'a', x: 20, y: 100 }],
      center: { x: 100, y: 100 },
      axis: { x: 0, y: -1 },
      offset: 60,
      gap: 40,
      bounds: { width: 200, height: 200, marginX: 40, marginY: 20 },
      sizes: { a: { width: 260, height: 40 } },
    })
    expect(placed[0]?.label.x).toBe(100)
  })

  it('moves a label with no room beside its marker just past it, so the label never hides its own pain point', () => {
    // A large phone: the shoulder marker is 40px off the body's axis and its label measures 190 by 66.
    const marker = { x: 239, y: 120 }
    const input = {
      markers: [{ id: 'shoulder', ...marker }],
      center: { x: 199, y: 250 },
      axis: { x: 0, y: -1 },
      offset: 123,
      gap: 76,
      bounds: { width: 398, height: 500, marginX: 140, marginY: 44 },
      sizes: { shoulder: { width: 190, height: 66 } },
    }
    const covers = (label: { x: number; y: number }) => Math.abs(marker.x - label.x) < 95 + 10 && Math.abs(marker.y - label.y) < 33 + 10
    const label = layoutLabels(input)[0]?.label ?? { x: 0, y: 0 }
    expect(covers(label)).toBe(false)
    // Towards the feet: never up over the face.
    expect(label.y).toBeGreaterThan(marker.y)
    expect(label.x - 95).toBeGreaterThanOrEqual(6)
    expect(label.x + 95).toBeLessThanOrEqual(398 - 6)

    // At the feet end of the stage there is no room below, so the label goes above its marker instead.
    const low = { x: 239, y: 470 }
    const lowLabel = layoutLabels({ ...input, markers: [{ id: 'shoulder', ...low }] })[0]?.label ?? { x: 0, y: 0 }
    expect(lowLabel.y + 33).toBeLessThanOrEqual(low.y - 10)
    expect(lowLabel.y - 33).toBeGreaterThanOrEqual(6)

    // With room beside the marker, as on a tablet, nothing moves.
    const wide = layoutLabels({ ...input, center: { x: 500, y: 250 }, markers: [{ id: 'shoulder', x: 540, y: 120 }], offset: 300, bounds: { width: 1000, height: 500, marginX: 140, marginY: 44 } })[0]
    expect(wide?.label.y).toBe(120)
  })

  it('places labels above and below when the table runs left to right', () => {
    const placed = layoutLabels({
      markers: [{ id: 'a', x: 300, y: 260 }],
      center: { x: 400, y: 300 },
      axis: { x: -1, y: 0 },
      offset: 150,
      gap: 150,
      bounds,
    })
    expect(placed[0]?.label.y).toBeLessThan(300)
  })

  it('keeps every label on the stage when labels crowd one end of the axis', () => {
    const placed = layoutLabels({
      markers: [
        { id: 'a', x: 700, y: 250 },
        { id: 'b', x: 720, y: 255 },
        { id: 'c', x: 740, y: 260 },
      ],
      center: { x: 400, y: 300 },
      axis: { x: 1, y: 0 },
      offset: 150,
      gap: 200,
      bounds,
    })
    for (const item of placed) {
      expect(item.label.x).toBeGreaterThanOrEqual(60)
      expect(item.label.x).toBeLessThanOrEqual(740)
    }
    const xs = placed.map((item) => item.label.x).sort((a, b) => a - b)
    expect((xs[1] ?? 0) - (xs[0] ?? 0)).toBeGreaterThanOrEqual(199)
  })
})

describe('score discs', () => {
  const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

  it('part just enough to stay readable, around the same middle', () => {
    const [left, right] = easeApart([{ x: 100, y: 50 }, { x: 119, y: 50 }], 28) as [Point, Point]
    expect(apart(left, right)).toBeCloseTo(28)
    expect((left.x + right.x) / 2).toBeCloseTo(109.5)
    expect([left.y, right.y]).toEqual([50, 50])
  })

  it('stay on their areas when they have room, and part even on one spot', () => {
    const clear = [{ x: 0, y: 0 }, { x: 40, y: 0 }]
    expect(easeApart(clear, 28)).toEqual(clear)
    const [a, b] = easeApart([{ x: 5, y: 5 }, { x: 5, y: 5 }], 28) as [Point, Point]
    expect(apart(a, b)).toBeCloseTo(28)
  })
})

describe('side letters', () => {
  const stage = { width: 398, height: 500 }
  const head = { x: 0, y: -1 }
  const label = { x: 285, y: 260, width: 190, height: 66 }
  const covers = (point: { x: number; y: number }) =>
    Math.abs(point.x - label.x) < label.width / 2 && Math.abs(point.y - label.y) < label.height / 2

  it('stays where it is when no label covers it', () => {
    const letter = { x: 24, y: 250 }
    expect(clearOfLabels(letter, head, [label], stage)).toEqual(letter)
  })

  it('slides along the body, the shorter way, out from under a label', () => {
    const letter = { x: 374, y: 250 }
    expect(covers(letter)).toBe(true)
    const moved = clearOfLabels(letter, head, [label], stage)
    expect(covers(moved)).toBe(false)
    expect(moved.x).toBe(letter.x)
    // The label's top edge is nearer than its bottom edge, so the letter goes towards the head.
    expect(moved.y).toBeLessThan(label.y - label.height / 2)
    expect(moved.y).toBeGreaterThan(0)
  })

  it('goes the other way when the shorter way would leave the stage', () => {
    const high = { x: 285, y: 40, width: 190, height: 66 }
    const moved = clearOfLabels({ x: 374, y: 30 }, head, [high], stage)
    expect(moved.y).toBeGreaterThan(high.y + high.height / 2)
    expect(moved.y).toBeLessThan(stage.height)
  })

  it('still gets out when it starts at the very edge of a tiny stage', () => {
    const wide = { x: 141, y: 49, width: 170, height: 58 }
    const moved = clearOfLabels({ x: 158, y: 12 }, { x: -1, y: 0 }, [wide], { width: 288, height: 333 })
    expect(Math.abs(moved.x - wide.x)).toBeGreaterThan(wide.width / 2)
  })
})

describe('labels that do not fit', () => {
  const at = (id: string, markerX: number, labelX: number, y = 100): PlacedLabel => ({ id, marker: { x: markerX, y: y - 40 }, label: { x: labelX, y }, side: 1 })
  const sizes = { a: { width: 180, height: 30 }, b: { width: 180, height: 30 } }

  it('are found when two long names meet in the middle of a phone', () => {
    expect(labelsCollide([at('a', 160, 96), at('b', 194, 258)], sizes)).toBe(true)
    expect(labelsCollide([at('a', 160, 96), at('b', 194, 300)], sizes)).toBe(false)
  })

  it('are found when a label hides the point of another area', () => {
    expect(labelsCollide([at('a', 160, 96), at('b', 120, 400, 145)], sizes)).toBe(true)
  })

  it('never judges a single label, or one that is not measured yet', () => {
    expect(labelsCollide([at('a', 96, 96, 40)], sizes)).toBe(false)
    expect(labelsCollide([at('a', 160, 96), at('b', 194, 100)], {})).toBe(false)
  })
})
