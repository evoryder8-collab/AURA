import { isGap, splitAtGaps } from '@/domain/care'
import type { DemoPortrait } from '@/data/demo/model'
import { relativeDay, fmtShortDate } from '@/lib/formatting/time'
import { painWord } from '@/components/ui/pain'
import { along, samplePath, soften, traceCurve, type Sample } from './curve'
import { placeLabels, textWidth, type Label } from './text'

export type JourneyEntry = {
  readonly id: string
  readonly at: number
  /** 0 to 10. */
  readonly value: number
  /** Where it came from, in words: "logged at home", "arrival check with Pratana". */
  readonly source?: string | undefined
  readonly note?: boolean | undefined
}

export type JourneyVisit = {
  readonly id: string
  readonly at: number
  readonly name: string
  readonly portrait?: DemoPortrait | undefined
}

type Placed = JourneyEntry & { readonly x: number; readonly y: number }
export type JourneyRun = { readonly path: string; readonly area: string; readonly points: readonly Placed[]; readonly samples: readonly Sample[]; readonly from: number }

const DAY = 86_400_000
const LEVELS = [
  { word: 'Severe', at: 9.5 },
  { word: 'Strong', at: 7.5 },
  { word: 'Moderate', at: 5 },
  { word: 'Mild', at: 2.2 },
  { word: 'None', at: 0.55 },
] as const

/** Everything the journey curve draws, as plain numbers. Pure, so the awkward cases are testable. */
export function layoutJourney({
  entries,
  visits,
  from,
  to,
  now,
  width,
  height,
}: {
  entries: readonly JourneyEntry[]
  visits: readonly JourneyVisit[]
  from?: number | undefined
  to?: number | undefined
  now: number
  width: number
  height: number
}) {
  const wide = width >= 640
  const sorted = entries.filter((entry) => entry.at >= (from ?? -Infinity) && entry.at <= (to ?? Infinity)).sort((a, b) => a.at - b.at)
  const times = sorted.map((entry) => entry.at)
  const visitTimes = visits.map((visit) => visit.at)
  const start = from ?? Math.min(...times, ...visitTimes)
  const end = to ?? Math.max(...times, ...visitTimes)
  // On a phone the latest score stands above its light, so the curve gets the whole width.
  const bottom = height - (visits.length > 0 ? 70 : 34)
  // The scale always runs from 0 to 10; it stretches upwards until the reading, and the latest score, just have their room.
  const topFor = (value: number, room: number) => (value > 0 ? bottom - ((bottom - room) * 10) / value : 0)
  const box = {
    left: wide ? 36 : 20,
    right: width - (wide ? 124 : 26),
    top: Math.max(28, topFor(Math.max(0, ...sorted.map((entry) => entry.value)), 58), topFor(wide ? 0 : (sorted.at(-1)?.value ?? 0), 80)),
    bottom,
  }
  const y = (value: number) => box.bottom - (Math.min(10, Math.max(0, value)) / 10) * (box.bottom - box.top)
  const rawX = (at: number) => (end > start ? box.left + ((at - start) / (end - start)) * (box.right - box.left) : (box.left + box.right) / 2)
  const timeAt = (x: number) => (end > start ? start + ((x - box.left) / (box.right - box.left)) * (end - start) : start)

  // Entries minutes apart still need a hair of width between them, or the curve has no slope.
  const points: Placed[] = []
  for (const entry of sorted) points.push({ ...entry, x: Math.max(rawX(entry.at), (points.at(-1)?.x ?? -Infinity) + 1.5), y: y(entry.value) })

  let length = 0
  const runs: JourneyRun[] = splitAtGaps(points, (point) => point.at).map((group) => {
    // Bends are rounded only as far as the entries stand apart, so the line still meets every one of them.
    const apart = group.slice(1).map((point, index) => point.x - (group[index] as Placed).x).sort((a, b) => a - b)
    const samples = soften(traceCurve(group, 3), Math.min(wide ? 12 : 7, (apart[apart.length >> 1] ?? 0) * 0.3))
    const path = samplePath(samples)
    const first = group[0] as Placed
    const last = group.at(-1) as Placed
    const run = { path, area: path && `${path}L${last.x} ${box.bottom}L${first.x} ${box.bottom}Z`, points: group, samples, from: length }
    length += samples.at(-1)?.length ?? 0
    return run
  })

  const runAt = (x: number) => runs.find((item) => x >= (item.points[0]?.x ?? 0) - 2 && x <= (item.points.at(-1)?.x ?? 0) + 2)
  /** The curve's height at an x, or null where nothing was recorded. */
  const curveAt = (x: number) => {
    const run = runAt(x)
    return run ? along(run.samples, 'x', x).y : null
  }
  /** How far along the drawn curves an x lies, or null where nothing was recorded. */
  const distanceAt = (x: number) => {
    const run = runAt(x)
    return run ? run.from + along(run.samples, 'x', x).length : null
  }
  /** Where a light that has travelled `distance` along the drawn curves stands, and where its tail `behind` it does; the tail never crosses a gap. */
  const travelled = (distance: number, behind = 0) => {
    const run = runs.findLast((item) => distance >= item.from) ?? runs[0]
    return run ? along(run.samples, 'length', distance - run.from - behind) : { x: box.left, y: box.bottom, length: 0 }
  }
  const span = (a: number, b: number) => {
    const heights = runs.flatMap((run) => run.samples.filter((sample) => sample.x >= a && sample.x <= b).map((sample) => sample.y))
    return heights.length > 0 ? { top: Math.min(...heights), bottom: Math.max(...heights) } : null
  }

  const first = points[0]
  const last = points.at(-1)

  const openings: Array<{ key: string; left: number; right: number }> = runs
    .slice(1)
    .map((run, index) => ({ key: run.points[0]?.id ?? '', left: runs[index]?.points.at(-1)?.x ?? 0, right: run.points[0]?.x ?? 0 }))
  if (first && isGap(start, first.at)) openings.unshift({ key: 'before', left: box.left, right: first.x })
  const trailing = Boolean(last && isGap(last.at, end))
  // "No entries" sits in the clear half of its opening: low when the neighbours are high, and the other way round.
  const gaps = openings.map((opening) => {
    const around = points.filter((point) => Math.abs(point.x - opening.left) < 40 || Math.abs(point.x - opening.right) < 40)
    const mean = around.reduce((sum, point) => sum + point.value, 0) / Math.max(1, around.length)
    return gapLabel(opening.key, (opening.left + opening.right) / 2, y(mean > 4.6 ? 1.6 : 8), opening.right - opening.left)
  })
  if (last && trailing) gaps.push(gapLabel('after', (last.x + 14 + width) / 2, y(1.6), width - last.x - 14))
  const words: Rect[] = gaps.map((gap) => ({ left: gap.x - gap.width / 2, right: gap.x + gap.width / 2, top: gap.y - 10, bottom: gap.y + (gap.stacked ? 26 : 10) }))

  const figure = last ? placeFigure(last, { wide, width, floor: box.bottom, span }) : null
  // Level words need a column of their own, which only a wide plot has; on a phone both scores carry their word.
  const levels = LEVELS.flatMap(({ word, at }) => {
    const left = box.right + 26
    const place = { left, right: left + textWidth(word, 15), top: y(at) - 9, bottom: y(at) + 9 }
    if (!wide || words.some((other) => touches(other, place))) return []
    return [{ word, x: left, y: y(at), clear: !figure || !touches(figure, place) }]
  })
  const opening = first && figure && points.length > 1 ? placeStart(first, { span, others: [figure, ...words] }) : null

  const inView = visits.filter((visit) => visit.at >= start && visit.at <= end).sort((a, b) => a.at - b.at)
  const faces = inView.map((visit) => {
    const x = rawX(visit.at)
    return { ...visit, x, top: curveAt(x) }
  })
  const spacing = Math.min(Infinity, ...faces.slice(1).map((face, index) => face.x - (faces[index]?.x ?? 0)))
  const face = spacing >= 36 ? 30 : spacing >= 27 ? 23 : 0

  // Dates under the baseline: the start and the end always, then the latest entry, then round steps where they fit.
  const dates: Label[] = first && last
    ? placeLabels(
        [
          { key: 'start', text: fmtShortDate(start), x: rawX(start) },
          ...(end > start ? [{ key: 'end', text: relativeDay(end, now) === 'Today' ? 'Today' : fmtShortDate(end), x: rawX(end) }] : []),
          ...(last.at < end ? [{ key: 'last', text: fmtShortDate(last.at), x: last.x }] : []),
          ...middleDates(start, end, box.right - box.left).map((at) => ({ key: String(at), text: fmtShortDate(at), x: rawX(at) })),
        ],
        width,
      )
    : []

  return { wide, box, points, runs, length, first, last, figure, opening, levels, gaps, trailing, faces, face, dates, start, end, y, curveAt, distanceAt, travelled, span, timeAt, rawX }
}

type Rect = { left: number; right: number; top: number; bottom: number }
const touches = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

type Span = (a: number, b: number) => { top: number; bottom: number } | null

/** The latest score: beside its light on a wide plot; on a narrow one above it, or under the curve when that falls steeply. */
function placeFigure(last: Placed, { wide, width, floor, span }: { wide: boolean; width: number; floor: number; span: Span }): Rect {
  const wideWord = textWidth(painWord(last.value), wide ? 18 : 15, 650)
  const across = Math.ceil(Math.max(wideWord, textWidth(String(last.value), wide ? 64 : 46, 760)))
  const rect = (left: number, top: number, high: number): Rect => ({ left, right: left + across, top, bottom: top + high })
  if (wide) return rect(last.x + 26, last.y - 40, 84)
  const left = Math.max(0, Math.min(width - across, last.x - across / 2))
  const roof = Math.min(last.y, span(left, left + across)?.top ?? last.y) - 14
  const inside = rect(last.x - 20 - across, Math.min(last.y - 34, floor - 66), 62)
  const ceiling = span(inside.left, inside.right)
  if (last.y - roof > 50 && inside.left >= 0 && ceiling && ceiling.bottom < inside.top - 10) return inside
  return rect(left, Math.max(0, roof - 62), 62)
}

/** The first score's bubble stands clear of the curve; it drops its word, then itself, when something else needs the room. */
function placeStart(first: Placed, { span, others }: { span: Span; others: readonly Rect[] }) {
  const left = Math.max(0, first.x - 20)
  for (const short of [false, true]) {
    const across = short ? 40 : 46 + textWidth(painWord(first.value), 15, 650)
    const top = Math.max(0, (span(first.x - 4, left + across)?.top ?? first.y) - 52)
    const place = { left, right: left + across, top, bottom: top + 38 }
    if ((short || first.y - top <= 78) && !others.some((other) => touches(other, place))) return { left, top, short }
  }
  return null
}

function gapLabel(key: string, x: number, y: number, room: number) {
  const line = textWidth('No entries', 14, 500)
  const stacked = room < line + 12
  // Two lines are lifted clear of the short stems that visits without entries stand on.
  return { key, x, y: stacked ? y - 18 : y, stacked, width: stacked ? 52 : line + 6 }
}

export type JourneyLayout = ReturnType<typeof layoutJourney>

function middleDates(start: number, end: number, width: number) {
  const days = (end - start) / DAY
  const step = [1, 2, 3, 7, 14, 28, 56, 84].find((candidate) => (candidate / days) * width >= 104)
  if (!step || days < 2) return []
  return Array.from({ length: Math.floor(days / step) }, (_, index) => start + (index + 1) * step * DAY).filter((at) => at < end)
}
