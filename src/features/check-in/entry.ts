import { areaKey, areaLabel, choosableSides, expandSide, getRegion, parseAreaKey, type AnatomicalSide, type AreaKey, type ChosenSide, type RegionId } from '@/domain/care'

/** One place and how strong it is; no strength yet is `null`. */
export type Spot = { readonly id: number; readonly region: RegionId; readonly side: ChosenSide; readonly pain: number | null }
/** What is being recorded. `active` is the spot whose strength is being set, or none while the next one is picked. */
export type Entry = { readonly spots: readonly Spot[]; readonly active: number | null }

export const NOTHING: Entry = { spots: [], active: null }

/** "Calves", but "Lower back, both sides": where the plural is the same word, the sides are said. */
export function spotLabel({ region, side }: Pick<Spot, 'region' | 'side'>) {
  if (side !== 'both') return areaLabel(region, side)
  const { label, plural } = getRegion(region)
  return plural === label ? `${label}, both sides` : plural
}
export const spotAreas = ({ region, side }: Pick<Spot, 'region' | 'side'>): AreaKey[] => expandSide(region, side).map((each) => areaKey(region, each))

const newId = (spots: readonly Spot[]) => Math.max(0, ...spots.map((spot) => spot.id)) + 1

/** A tap on a place. No place is ever recorded twice: tapped again, it is the one being changed. */
export function chooseSpot({ spots }: Entry, region: RegionId, side: AnatomicalSide): Entry {
  const existing = spots.find((spot) => spot.region === region && expandSide(region, spot.side).includes(side))
  if (existing && existing.side !== 'both') return { spots, active: existing.id }
  if (existing) {
    // One side of a pair scored together goes its own way; the other keeps its score.
    const other = { ...existing, id: newId(spots), side: side === 'left' ? ('right' as const) : ('left' as const) }
    return { spots: spots.flatMap((spot) => (spot === existing ? [{ ...spot, side }, other] : [spot])), active: existing.id }
  }
  // A place without a strength yet was a near miss: the next tap moves it.
  const kept = spots.filter((spot) => spot.pain !== null)
  const id = newId(spots)
  return { spots: [...kept, { id, region, side, pain: null }], active: id }
}

export const changeSpot = ({ spots, active }: Entry, id: number, patch: Partial<Pick<Spot, 'side' | 'pain'>>): Entry => ({
  spots: spots.map((spot) => (spot.id === id ? { ...spot, ...patch } : spot)),
  active,
})

export function removeSpot({ spots }: Entry, id: number): Entry {
  const left = spots.filter((spot) => spot.id !== id)
  return { spots: left, active: left.find((spot) => spot.pain === null)?.id ?? null }
}

/** The sides this spot may take; one that another spot already covers says so. */
export const sideChoices = (spots: readonly Spot[], spot: Spot) =>
  choosableSides(spot.region).map((side) => {
    const taken = spots.filter((other) => other.id !== spot.id && other.region === spot.region).flatMap(spotAreas)
    const clash = expandSide(spot.region, side).find((each) => taken.includes(areaKey(spot.region, each)))
    return { side, reason: clash ? `${areaLabel(spot.region, clash)} is already added` : undefined }
  })

/** A place by name: one side, or both sides at once when neither stands alone in this entry yet. */
export function chooseAreas(entry: Entry, areas: readonly string[], pain: number | null = null): Entry {
  const [first, second] = areas.flatMap((area) => parseAreaKey(area) ?? [])
  if (!first) return entry
  const known = entry.spots.some((spot) => spot.region === first.region)
  const next = chooseSpot(entry, first.region, first.side)
  const both = !known && second?.region === first.region && second.side !== first.side
  return changeSpot(next, next.active ?? 0, { ...(both ? { side: 'both' as const } : {}), ...(pain === null ? {} : { pain }) })
}

export type Place = { readonly areas: readonly AreaKey[]; readonly label: string; readonly pain: number; readonly observedAt: string }

type Scored = { region: RegionId; side: AnatomicalSide; pain: number; observedAt: string }

/** Scored areas in the given order; two sides scored alike in one entry are one place. */
export function placesOf(scores: ReadonlyMap<AreaKey, Scored>, order: readonly AreaKey[] = [...scores.keys()]): Place[] {
  const places: Place[] = []
  for (const area of order) {
    const point = scores.get(area)
    if (!point || places.some((place) => place.areas.includes(area))) continue
    const twin = point.side === 'centre' ? undefined : scores.get(areaKey(point.region, point.side === 'left' ? 'right' : 'left'))
    const alike = twin && twin.pain === point.pain && twin.observedAt === point.observedAt
    places.push({
      areas: alike ? [areaKey(point.region, 'left'), areaKey(point.region, 'right')] : [area],
      label: spotLabel({ region: point.region, side: alike ? 'both' : point.side }),
      pain: point.pain,
      observedAt: point.observedAt,
    })
  }
  return places
}
