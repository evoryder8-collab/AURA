/**
 * The people who fill the practice around the stories: one line each, so their records stay light.
 * `plan.ts` decides on which days they come; `createDemoState` turns that into records.
 */
import type { AreaKey } from '@/domain/care'
import { DEMO_CLIENT_IDS } from './people'

export type Regular = {
  key: keyof typeof DEMO_CLIENT_IDS
  /** Their rhythm. Two visits are never closer together than this. */
  everyWeeks: 1 | 2 | 3
  /** The time they like to come, in minutes after midnight. */
  prefers: number
  /** Booked minutes, 60 when omitted. */
  duration?: 45 | 75 | 90
  /** Extra minutes given at their latest visit. */
  extra?: number
  area: AreaKey
  /** Scores at arrival, the latest visit last. An earlier visit than the list covers repeats the first. */
  pains: readonly number[]
  /** What they write when they log at home between two visits. */
  log: string
}

const at = (hour: number, minute = 0) => hour * 60 + minute

export const REGULARS: readonly Regular[] = [
  { key: 'ruben', everyWeeks: 1, prefers: at(9), area: 'lower_back:right', pains: [4, 5, 4, 4], log: 'Long drive, stiff when I got out.' },
  { key: 'ida', everyWeeks: 1, prefers: at(10, 30), extra: 4, area: 'shoulder:right', pains: [5, 4, 4, 3], log: 'Swam twenty lengths, slow.' },
  { key: 'dario', everyWeeks: 1, prefers: at(15), area: 'forearm:right', pains: [5, 4, 3], log: 'Typed all week, wrist rest helped.' },
  { key: 'kofi', everyWeeks: 1, prefers: at(9), area: 'upper_back:centre', pains: [5, 4, 3], log: 'Fine most of the week.' },
  { key: 'petra', everyWeeks: 1, prefers: at(13, 30), duration: 75, area: 'neck:left', pains: [4, 4, 3], log: 'Turned my head too fast reversing the car.' },
  { key: 'saskia', everyWeeks: 1, prefers: at(12), area: 'shoulder:left', pains: [3, 3, 4], log: 'Carried boxes for two days.' },
  { key: 'emeka', everyWeeks: 1, prefers: at(16, 30), area: 'thigh_front:right', pains: [4, 3, 2], extra: 3, log: 'Back on the rowing machine, short session.' },
  { key: 'ingrid', everyWeeks: 1, prefers: at(10), area: 'hand:left', pains: [4, 4, 4], log: 'Mornings are the stiffest.' },
  { key: 'noor', everyWeeks: 1, prefers: at(14, 30), area: 'neck:right', pains: [5, 4, 3], log: 'Slept well two nights in a row.' },
  { key: 'hugo', everyWeeks: 1, prefers: at(11), area: 'knee:right', pains: [3, 3, 3], log: 'Stairs are all right this week.' },
  { key: 'renata', everyWeeks: 1, prefers: at(15, 30), area: 'lower_back:left', pains: [5, 5, 4, 3], log: 'Gave the garden a rest.' },
  { key: 'stellan', everyWeeks: 1, prefers: at(9, 30), area: 'hip:left', pains: [4, 4, 4], extra: 5, log: 'Walked to the harbour and back.' },
  { key: 'carmen', everyWeeks: 1, prefers: at(16), area: 'shoulder_blade:left', pains: [2, 3, 4], log: 'Two late nights at the desk.' },
  { key: 'casper', everyWeeks: 1, prefers: at(12, 30), area: 'neck:centre', pains: [4, 4, 3], log: 'New chair at work, better already.' },
  { key: 'tilda', everyWeeks: 2, prefers: at(13), area: 'glute:left', pains: [5, 4, 3], log: 'Sat through a long meeting without shifting about.' },
  { key: 'henrik', everyWeeks: 2, prefers: at(11, 30), duration: 90, area: 'hip:left', pains: [4, 4, 4], log: 'Same as last time.' },
  { key: 'luca', everyWeeks: 1, prefers: at(16, 30), area: 'calf:left', pains: [4, 3], log: 'Football on Sunday, a little tight after.' },
  { key: 'piotr', everyWeeks: 2, prefers: at(14), area: 'elbow:right', pains: [5, 4], log: 'Better when I rest it.' },
  { key: 'maeve', everyWeeks: 3, prefers: at(12, 30), area: 'upper_back:centre', pains: [3, 2], log: 'Exams, so mostly sitting.' },

  { key: 'marek', everyWeeks: 1, prefers: at(11), duration: 75, area: 'shoulder_blade:left', pains: [6, 5, 4, 4], extra: 5, log: 'Office chair again. Got up more often.' },

  { key: 'yuki', everyWeeks: 1, prefers: at(9), area: 'mid_back:centre', pains: [6, 5, 4, 3], log: 'Better after a walk at lunch.' },
  { key: 'oskar', everyWeeks: 1, prefers: at(13, 30), area: 'knee:left', pains: [4, 4, 3, 3], log: 'Took the bicycle out for the first time this month.' },
  { key: 'bruno', everyWeeks: 1, prefers: at(15, 30), duration: 75, area: 'knee:right', pains: [4, 4, 4], log: 'Knelt to fix the sink, a bit sore.' },
  { key: 'greta', everyWeeks: 1, prefers: at(14), extra: 3, area: 'hand:right', pains: [5, 4, 3], log: 'Knitted for an hour.' },
  { key: 'mateo', everyWeeks: 1, prefers: at(10), area: 'lower_back:left', pains: [4, 3, 3], log: 'Lifted properly this time.' },
  { key: 'tobias', everyWeeks: 1, prefers: at(10, 30), duration: 90, area: 'thigh_back:left', pains: [6, 5, 4, 3], log: 'Cycled to work twice.' },
  { key: 'bettina', everyWeeks: 1, prefers: at(9, 30), area: 'neck:centre', pains: [4, 4, 4], log: 'Slept on the other pillow.' },
  { key: 'ayumi', everyWeeks: 1, prefers: at(16, 30), area: 'forearm:left', pains: [3, 2, 2], log: 'Practised for an hour, hands warm.' },
  { key: 'leif', everyWeeks: 1, prefers: at(11), area: 'shoulder:left', pains: [3, 3, 4], log: 'Reached for the top shelf, felt it.' },
  { key: 'viktor', everyWeeks: 1, prefers: at(16), area: 'lower_back:centre', pains: [5, 4, 4], extra: 4, log: 'Stood all day at the market.' },
  { key: 'anselm', everyWeeks: 1, prefers: at(10), area: 'foot:left', pains: [4, 4, 4], log: 'Slow walk with the dog.' },
  { key: 'delphine', everyWeeks: 1, prefers: at(15), area: 'shoulder_blade:right', pains: [5, 4, 3], log: 'Stretched in the evening.' },
  { key: 'anouk', everyWeeks: 2, prefers: at(14, 30), area: 'shin:left', pains: [5, 4, 3], log: 'Easy run, no problem after.' },
  { key: 'rafael', everyWeeks: 2, prefers: at(12, 30), duration: 45, area: 'upper_arm:right', pains: [4, 3], log: 'Lifted the children all weekend.' },
  { key: 'priya', everyWeeks: 2, prefers: at(16, 30), area: 'neck:left', pains: [3, 3], log: 'About the same.' },
  { key: 'idris', everyWeeks: 2, prefers: at(12), area: 'glute:right', pains: [4, 3], log: 'Easier on the train this week.' },
  { key: 'zora', everyWeeks: 3, prefers: at(13), area: 'mid_back:centre', pains: [4, 3], log: 'Quiet week.' },
]
