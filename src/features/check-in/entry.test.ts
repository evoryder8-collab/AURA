import { describe, expect, it } from 'vitest'
import type { AreaKey } from '@/domain/care'
import { changeSpot, chooseAreas, chooseSpot, NOTHING, placesOf, removeSpot, sideChoices, type Entry } from './entry'

const plain = (entry: Entry) => entry.spots.map(({ region, side, pain }) => `${region}:${side}=${pain}`)
const scored = (entry: Entry, pain: number) => changeSpot(entry, entry.active ?? 0, { pain })

describe('an entry being recorded', () => {
  it('moves a place that has no strength yet, and keeps every scored one', () => {
    const near = chooseSpot(NOTHING, 'chest', 'centre')
    const right = chooseSpot(near, 'shoulder', 'left')
    expect(plain(right)).toEqual(['shoulder:left=null'])
    const two = chooseSpot(scored(right, 6), 'neck', 'centre')
    expect(plain(two)).toEqual(['shoulder:left=6', 'neck:centre=null'])
  })

  it('opens a recorded place again instead of recording it twice', () => {
    const one = scored(chooseSpot(NOTHING, 'knee', 'left'), 4)
    const two = scored(chooseSpot(one, 'calf', 'right'), 2)
    const again = chooseSpot(two, 'knee', 'left')
    expect(plain(again)).toEqual(['knee:left=4', 'calf:right=2'])
    expect(again.spots.find((spot) => spot.id === again.active)?.region).toBe('knee')
  })

  it('lets one side of a pair go its own way without losing the other’s score', () => {
    const pair = chooseAreas(NOTHING, ['shoulder:left', 'shoulder:right'], 6)
    expect(plain(pair)).toEqual(['shoulder:both=6'])
    const left = scored(chooseSpot(pair, 'shoulder', 'left'), 0)
    expect(plain(left)).toEqual(['shoulder:left=0', 'shoulder:right=6'])
  })

  it('never lets two spots cover the same side', () => {
    const right = scored(chooseSpot(NOTHING, 'shoulder', 'right'), 3)
    const both = chooseAreas(right, ['shoulder:left', 'shoulder:right'])
    expect(plain(both)).toEqual(['shoulder:right=3', 'shoulder:left=null'])
    const left = both.spots.find((spot) => spot.side === 'left')
    if (!left) throw new Error('no left')
    expect(sideChoices(both.spots, left).map(({ side, reason }) => [side, reason])).toEqual([
      ['left', undefined],
      ['right', 'Right shoulder is already added'],
      ['both', 'Right shoulder is already added'],
    ])
    const alone = removeSpot(both, right.active ?? 0)
    expect(sideChoices(alone.spots, left).every(({ reason }) => reason === undefined)).toBe(true)
  })

  it('takes a score along and ignores a place it does not know', () => {
    expect(plain(chooseAreas(NOTHING, ['hip:right'], 5))).toEqual(['hip:right=5'])
    expect(chooseAreas(NOTHING, ['tail:left'], 5)).toBe(NOTHING)
  })
})

describe('recent places', () => {
  it('names two sides once when one entry scored them alike', () => {
    const at = '2026-11-20T10:00:00.000Z'
    const latest = new Map<AreaKey, { region: 'foot' | 'calf'; side: 'left' | 'right'; pain: number; observedAt: string }>([
      ['foot:left', { region: 'foot', side: 'left', pain: 2, observedAt: at }],
      ['foot:right', { region: 'foot', side: 'right', pain: 2, observedAt: at }],
      ['calf:left', { region: 'calf', side: 'left', pain: 2, observedAt: at }],
      ['calf:right', { region: 'calf', side: 'right', pain: 3, observedAt: at }],
    ])
    expect(placesOf(latest).map(({ label, pain }) => `${label} ${pain}`)).toEqual(['Ankles and feet 2', 'Left calf 2', 'Right calf 3'])
  })
})
