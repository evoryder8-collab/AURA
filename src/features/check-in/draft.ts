import { choosableSides, isRegionId } from '@/domain/care'
import { dayKey } from '@/lib/formatting/time'
import { NOTHING, type Entry, type Spot } from './entry'

export const WHENS = ['now', 'earlier', 'yesterday'] as const
export type When = (typeof WHENS)[number]
/** Everything typed or tapped before Save. */
export type Draft = { readonly entry: Entry; readonly when: When; readonly note: string; readonly ease: number | null }

export const NO_DRAFT: Draft = { entry: NOTHING, when: 'now', note: '', ease: null }
export const NOTE_MAX = 280

/** Kept in this tab only, so closing the page, a reload or a failed save loses nothing. */
const keyFor = (clientId: string) => `aura-log-draft:${clientId}`
const isScore = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 10

function isSpot(value: unknown): value is Spot {
  const spot = value as Partial<Spot> | null
  return Boolean(spot) && Number.isInteger(spot?.id) && isRegionId(spot?.region) && choosableSides(spot.region).some((side) => side === spot.side) && (spot.pain === null || isScore(spot.pain))
}

/** Yesterday's half-finished entry is not today's: "now" would no longer mean what it said. */
export function readDraft(clientId: string, now: number): Draft {
  try {
    const saved = JSON.parse(sessionStorage.getItem(keyFor(clientId)) ?? 'null') as (Partial<Draft> & { day?: string }) | null
    if (!saved || saved.day !== dayKey(now)) return NO_DRAFT
    const spots = Array.isArray(saved.entry?.spots) ? saved.entry.spots.filter(isSpot) : []
    return {
      entry: { spots, active: spots.find((spot) => spot.id === saved.entry?.active)?.id ?? null },
      when: WHENS.find((when) => when === saved.when) ?? 'now',
      note: typeof saved.note === 'string' ? saved.note.slice(0, NOTE_MAX) : '',
      ease: isScore(saved.ease) ? saved.ease : null,
    }
  } catch {
    return NO_DRAFT
  }
}

export function keepDraft(clientId: string, draft: Draft, now: number) {
  try {
    const empty = !draft.entry.spots.length && !draft.note && draft.ease === null && draft.when === 'now'
    if (empty) sessionStorage.removeItem(keyFor(clientId))
    else sessionStorage.setItem(keyFor(clientId), JSON.stringify({ ...draft, day: dayKey(now) }))
  } catch {
    // Storage is full or blocked: the entry still lives on the page.
  }
}
