import type { FieldComet } from '@/components/charts/CometField'
import type { CometRow } from '@/components/charts/CometTracks'
import type { DayBooking } from '@/components/charts/DayRibbon'
import type { GiftPart } from '@/components/charts/MinutesGift'
import type { JourneyEntry, JourneyVisit } from '@/components/charts/journey-layout'
import type { LevelPoint } from '@/components/charts/LevelBars'
import type { ResponseVisit } from '@/components/charts/ResponseStrip'

import { areaSeries, changeAmount, changePhrase, easeTrend, movementPhrase, movementTrend, painTrend, stiffnessTrend, type ThenNow } from '@/domain/care'
import { createDemoState } from '@/data/demo/fixtures'
import { DEMO_CLIENT_IDS } from '@/data/demo/people'
import { clientObservations, getTherapist } from '@/data/demo/selectors'

/** Fictional data for the gallery, realistic and awkward. Days are counted back from a fixed moment. */
export const NOW = Date.parse('2026-12-22T12:00:00Z')
const day = (ago: number, hour = 9) => NOW - ago * 86_400_000 + (hour - 13) * 3_600_000

const pratana = { name: 'Pratana Halstrick', portrait: { hero: 'portraits/pratana-hero.webp', avatar: 'portraits/pratana-avatar.webp' } }
const wassana = { name: 'Wassana Schlaepfer', portrait: { hero: 'portraits/wassana-hero.webp', avatar: 'portraits/wassana-avatar.webp' } }
export const TEAM = [pratana, wassana] as const

const series = (values: ReadonlyArray<readonly [ago: number, value: number, source?: string, note?: boolean]>): JourneyEntry[] =>
  values.map(([ago, value, source = 'logged at home', note = false], index) => ({ id: `e${index}`, at: day(ago, 8 + (index % 3) * 4), value, source, note }))
const visitsOn = (agos: readonly number[]): JourneyVisit[] => agos.map((ago, index) => ({ id: `v${index}`, at: day(ago, 10), ...TEAM[index % 2]! }))

export const JOURNEYS: Record<string, { title: string; entries: JourneyEntry[]; visits: JourneyVisit[]; from?: number; to?: number }> = {
  down: {
    title: 'Down from 7 to 2, eight entries',
    entries: series([[42, 7, 'arrival check'], [41, 6, 'the day after the visit'], [36, 6], [33, 5, 'arrival check', true], [27, 4], [21, 5, 'arrival check with Pratana'], [14, 3, 'the day after the visit', true], [7, 2]]),
    visits: visitsOn([42, 33, 21, 15]),
  },
  gap: {
    title: 'A gap, and nothing since',
    entries: series([[42, 5, 'arrival check'], [41, 4], [35, 6, 'arrival check'], [34, 4], [31, 4], [29, 5, 'arrival check'], [28, 6], [17, 6, 'arrival check'], [16, 5], [13, 5], [10, 6, 'arrival check', true], [9.6, 5]]),
    visits: visitsOn([42, 35, 29, 23, 17, 10]),
    to: NOW,
  },
  three: { title: 'Three entries', entries: series([[20, 8, 'arrival check'], [13, 5], [7, 4]]), visits: visitsOn([20]) },
  many: {
    title: 'Forty entries',
    entries: series(Array.from({ length: 40 }, (_, index) => [78 - index * 2, Math.max(1, Math.min(9, Math.round(7.5 - index * 0.13 + Math.sin(index * 1.7) * 1.3)))] as const)),
    visits: visitsOn([78, 71, 64, 57, 50, 43, 36, 29, 22, 15, 8, 1]),
  },
  flat: { title: 'No change', entries: series([[30, 5], [24, 5], [17, 5], [10, 5], [3, 5]]), visits: visitsOn([24, 10]) },
  rising: { title: 'Rising', entries: series([[28, 2], [21, 3, 'arrival check'], [14, 5], [8, 6], [2, 8, 'arrival check', true]]), visits: visitsOn([21, 2]) },
  one: { title: 'One entry', entries: series([[2, 6, 'logged at home', true]]), visits: [] },
  zero: { title: 'Down to zero', entries: series([[21, 10, 'arrival check'], [16, 4], [9, 1], [1, 0]]), visits: visitsOn([21, 9]) },
}

export const ROWS: CometRow[] = [
  { id: 'pain', label: 'Pain', tone: 'pain', first: { place: 0.3, text: '7' }, latest: { place: 0.8, text: '2' }, change: '5 points lower', detail: 'First on 10 Nov, latest on 15 Dec' },
  { id: 'stiff', label: 'Stiffness', first: { place: 0.3, text: '7' }, latest: { place: 0.5, text: '5' }, change: '2 points lower', detail: 'First on 10 Nov, latest on 15 Dec' },
  { id: 'turn', label: 'Turning left', first: { place: 0.75, text: '60°' }, latest: { place: 0.65, text: '52°' }, change: '8 degrees less', detail: 'First on 10 Nov, latest on 15 Dec' },
  { id: 'goal', label: '“Turn to look behind the car without pain”', first: { place: 0.4, text: '4' }, latest: { place: 0.4, text: '4' }, change: 'Same ease as at first', detail: 'Rated on 10 Nov and 15 Dec' },
  { id: 'lift', label: 'Lifting the arm', latest: { place: 0.77, text: '140°' }, change: 'Measured once, on 15 Dec' },
]

const WORDS = { '-2': 'Much worse', '-1': 'A little worse', '0': 'About the same', '1': 'A little better', '2': 'Much better' } as const
export const RESPONSES: ResponseVisit[] = ([1, 2, 0, null, -1, 1, 2, -2, 0, 1, 1, null, 2, 2] as const).map((value, index) => {
  const person = TEAM[index % 2]!
  return { id: `r${index}`, at: day(80 - index * 6), value, word: value === null ? 'No reply' : WORDS[value], who: person.name, portrait: person.portrait }
})

export const GOAL = [2, 3, 4, 4, 6, 7, 8].map((value, index) => ({ id: `goal-${index}`, at: day(50 - index * 8), value }))

export const STIFFNESS: LevelPoint[] = [7, 7, 6, 6, 4, 3].map((value, index) => ({ id: `s${index}`, at: day(42 - index * 7), value, who: TEAM[index % 2]!.name }))

const at = (hour: number, minute = 0) => Date.parse('2026-12-22T00:00:00Z') + (hour - 1) * 3_600_000 + minute * 60_000
export const DAY: DayBooking[] = [
  { id: 'a', start: at(9), minutes: 90, name: 'Noa Lindqvist', state: 'done' },
  { id: 'b', start: at(11), minutes: 60, name: 'Mira Ellison', state: 'now' },
  { id: 'c', start: at(13, 30), minutes: 75, name: 'Sage Okafor', state: 'next' },
  { id: 'd', start: at(15), minutes: 60, name: 'Theodora Vandenberghe', state: 'later' },
  { id: 'e', start: at(17), minutes: 45, name: 'Jun Park', state: 'later' },
]

export const FIELD: FieldComet[][] = [
  [
    { id: 'a', name: 'Noa', first: 7, latest: 2 },
    { id: 'b', name: 'Theo', first: 5, latest: 1 },
    { id: 'c', name: 'Marek', first: 6, latest: 4 },
    { id: 'd', name: 'Tilda', first: 5, latest: 3 },
    { id: 'e', name: 'Kofi', first: 5, latest: 3 },
  ],
  [{ id: 'f', name: 'Mira', first: 5, latest: 5 }],
  [{ id: 'g', name: 'Lena', first: 4, latest: 6 }],
]

export const GIFT: GiftPart[] = [
  { id: 'p', ...pratana, minutes: 35, detail: 'on 4 visits' },
  { id: 'w', ...wassana, minutes: 10, detail: 'on 2 visits' },
]

export const MOVES = [
  { movement: 'neck_rotation', side: 'left', label: 'Turning the head to the left', first: 45, latest: 68, typical: 80, caption: '23 degrees more than at first' },
  { movement: 'neck_rotation', side: 'right', label: 'Turning the head to the right', first: 60, latest: 52, typical: 80, caption: '8 degrees less than at first' },
  { movement: 'shoulder_abduction', side: 'left', label: 'Lifting the left arm sideways', first: 95, latest: 140, typical: 180, caption: '45 degrees more than at first' },
  { movement: 'shoulder_abduction', side: 'right', label: 'Lifting the right arm sideways', first: 40, latest: 40, typical: 180, caption: 'The same as at first' },
  { movement: 'shoulder_flexion', side: 'right', label: 'Lifting the right arm forward', first: 110, latest: 165, typical: 180, caption: '55 degrees more than at first' },
  { movement: 'shoulder_flexion', side: 'left', label: 'Lifting the left arm forward', latest: 85, typical: 180, caption: 'Measured once' },
  { movement: 'shoulder_external_rotation', side: 'right', label: 'Turning the right arm out', first: 30, latest: 62, typical: 90, caption: '32 degrees more than at first' },
  { movement: 'shoulder_external_rotation', side: 'left', label: 'Turning the left arm out', first: 70, latest: 45, typical: 90, caption: '25 degrees less than at first' },
  { movement: 'trunk_flexion', side: 'centre', label: 'Bending forward', first: 38, latest: 55, typical: 60, caption: '17 degrees more than at first' },
  { movement: 'trunk_flexion', side: 'centre', label: 'Bending forward, stiff', first: 30, latest: 15, typical: 60, caption: '15 degrees less than at first' },
] as const

/** The demo client whose story every chart tells, read from the demo data the way a screen reads it. */
export const STORY = (() => {
  const state = createDemoState(new Date(NOW))
  const mine = <T extends { clientId: string }>(items: readonly T[]) => items.filter((item) => item.clientId === DEMO_CLIENT_IDS.noa)
  const points = areaSeries(clientObservations(state, DEMO_CLIENT_IDS.noa), [], 'lower_back:centre')
  const pain = painTrend(points)
  const bend = { movement: 'trunk_flexion', side: 'centre' } as const
  const row = (id: string, label: string, trend: ThenNow | null, place: (value: number) => number, tone: CometRow['tone'] = 'measure'): CometRow[] =>
    trend
      ? [{
          id,
          label,
          tone,
          first: { place: place(trend.first.value), text: String(trend.first.degrees ? `${trend.first.degrees}°` : trend.first.value) },
          latest: { place: place(trend.latest.value), text: String(trend.latest.degrees ? `${trend.latest.degrees}°` : trend.latest.value) },
          change: changeAmount(trend),
        }]
      : []
  return {
    title: pain ? changePhrase(pain) : '',
    entries: points.map((point): JourneyEntry => ({ id: point.observationId, at: Date.parse(point.observedAt), value: point.pain, note: Boolean(point.note) })),
    visits: mine(state.appointments)
      .filter((item) => item.status === 'completed')
      .map((item): JourneyVisit => {
        const who = getTherapist(state, item.therapistId)
        return { id: item.id, at: Date.parse(item.startsAt), name: who?.displayName ?? 'Your therapist', portrait: who?.portrait }
      }),
    rows: [
      ...row('pain', 'Lower back pain', pain, (value) => 1 - value / 10, 'pain'),
      ...row('stiffness', 'Stiffness', stiffnessTrend(mine(state.stiffness)), (value) => 1 - value / 10),
      ...row('bend', movementPhrase(bend), movementTrend(mine(state.rom).filter((item) => item.movement === bend.movement)), (value) => Math.min(1, value / 100)),
      ...row('ease', mine(state.goals)[0]?.wording ?? 'Goal', easeTrend(mine(state.goalScores)), (value) => value / 10),
    ],
  }
})()
