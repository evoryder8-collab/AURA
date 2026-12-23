/**
 * What happened to each invented client, as plain data. `day` counts practice days from the day the
 * demo is opened: -1 is yesterday. `fixtures.ts` turns this into records that obey the booking rules.
 */
import type {
  AnatomicalSide,
  AreaKey,
  ArrivalConfirmation,
  ChosenSide,
  FunctionalGoal,
  MeasuredMovement,
  NoteVisibility,
  PainSelection,
  RegionId,
  SessionResponse,
} from '@/domain/care'
import { DEMO_CLIENT_IDS, DEMO_THERAPIST_IDS } from './people'

const P = DEMO_THERAPIST_IDS.amara
const W = DEMO_THERAPIST_IDS.sora
const C = DEMO_CLIENT_IDS

export type VisitSpec = {
  key: string
  clientId: string
  therapistId: string
  day: number
  hour?: number
  /** Booked minutes, 60 when omitted. */
  duration?: number
  /** Minutes the session really lasted; the booked length when omitted, so no extra care. */
  actual?: number
  sessionType?: string
  /** Areas scored at arrival. Omit when the client only confirmed earlier reports. */
  arrival?: PainSelection[]
  confirm?: Array<{ observationKey: string; area: ArrivalConfirmation['area'] }>
  stiffness?: Array<[AreaKey, number]>
  rom?: Array<MeasuredMovement & { degrees: number }>
  /** The next-day reply; omitted when the client never answered. */
  followUp?: { response: SessionResponse; pain: PainSelection[]; note?: string }
  goal?: number
}

export type HomeSpec = {
  key: string
  clientId: string
  day: number
  hour: number
  minute?: number
  pain: PainSelection[]
  note?: string
  goal?: number
}

/** `since` names the visit the goal was agreed at. Each client has at most one goal. */
export type GoalSpec = Omit<FunctionalGoal, 'createdAt'> & { since: string }

export type BookingSpec = {
  id: string
  clientId: string
  therapistId: string
  duration: number
  sessionType?: string
  at:
    | { /** From the half hour after next, or first thing on the next working day: always the next visit. */ soon: true }
    | { /** Calendar days ahead. */ day: number; minutes: number }
    | { /** The therapist's working days ahead, 0 being the first with time left. */ workday: number; minutes: number }
    | { /** Minutes after Noa's visit ends, the same day. */ afterNoa: number }
}

/** `after` names the visit, `minutes` how long after it finished the note was written. */
export type NoteSpec = { id: string; clientId: string; therapistId: string; after: string; minutes: number; visibility: NoteVisibility; body: string }

const place = (region: RegionId, side: ChosenSide) => (pain: number): PainSelection => ({ region, side, pain })
const turn = (side: Exclude<AnatomicalSide, 'centre'>, degrees: number) => ({ movement: 'neck_rotation', side, degrees }) as const
const raise = (side: Exclude<AnatomicalSide, 'centre'>, degrees: number) => ({ movement: 'shoulder_abduction', side, degrees }) as const
const bend = (degrees: number) => ({ movement: 'trunk_flexion', side: 'centre', degrees }) as const

const shoulder = place('shoulder', 'left')
const neck = place('neck', 'left')
const back = place('lower_back', 'centre')
const hip = place('hip', 'right')
const neckMid = place('neck', 'centre')
const head = place('head', 'centre')
const calf = place('calf', 'right')
const feet = place('foot', 'both')
const calves = place('calf', 'both')
const swim = place('shoulder', 'right')
const backRight = place('lower_back', 'right')
const neckRight = place('neck', 'right')
const blade = place('shoulder_blade', 'left')
const glute = place('glute', 'left')
const midBack = place('mid_back', 'centre')
const knee = place('knee', 'left')
const hipLeft = place('hip', 'left')
const forearm = place('forearm', 'right')
const upperBack = place('upper_back', 'centre')
const shin = place('shin', 'left')
const kneeRight = place('knee', 'right')
const hand = place('hand', 'right')
const backLeft = place('lower_back', 'left')
const thigh = place('thigh_back', 'left')
/** Lena's two shoulder blades, scored one by one. */
const blades = (left: number, right: number): PainSelection[] => [
  { region: 'shoulder_blade', side: 'left', pain: left },
  { region: 'shoulder_blade', side: 'right', pain: right },
]

export const HOME_LOGS: readonly HomeSpec[] = [
  { key: 'mira-h1', clientId: C.mira, day: -31, hour: 19, pain: [shoulder(4)], note: 'Desk day, tight by the evening.' },
  { key: 'mira-h2', clientId: C.mira, day: -24, hour: 8, minute: 30, pain: [shoulder(6)], note: 'Woke up stiff after sleeping on that side.', goal: 4 },
  { key: 'mira-h3', clientId: C.mira, day: -10, hour: 21, minute: 15, pain: [shoulder(5)], note: 'Better after the weekend; still catches when I reach back.' },

  { key: 'noa-h1', clientId: C.noa, day: -65, hour: 20, minute: 10, pain: [back(6)], note: 'Sat through a long dinner, had to get up twice.' },
  { key: 'noa-h2', clientId: C.noa, day: -62, hour: 7, minute: 45, pain: [back(7)], note: 'Stiff getting out of bed.' },
  { key: 'noa-h3', clientId: C.noa, day: -57, hour: 19, minute: 30, pain: [back(6)], note: 'Carried the shopping, felt it all evening.' },
  { key: 'noa-h4', clientId: C.noa, day: -54, hour: 18, minute: 5, pain: [back(5)] },
  { key: 'noa-h5', clientId: C.noa, day: -48, hour: 21, pain: [back(5)], note: 'Long day on my feet, but no worse for it.' },
  { key: 'noa-h6', clientId: C.noa, day: -45, hour: 17, minute: 40, pain: [back(4)], note: 'Walked around the lake without stopping.', goal: 5 },
  { key: 'noa-h7', clientId: C.noa, day: -38, hour: 19, minute: 15, pain: [back(7)], note: 'Moved the heavy planters. Sharp when I stand up.', goal: 3 },
  { key: 'noa-h8', clientId: C.noa, day: -36, hour: 8, minute: 20, pain: [back(6)], note: 'A little easier, still careful.' },
  { key: 'noa-h9', clientId: C.noa, day: -30, hour: 20, minute: 30, pain: [back(5)] },
  { key: 'noa-h10', clientId: C.noa, day: -27, hour: 18, minute: 50, pain: [back(4)], note: 'Back in the garden for twenty minutes.', goal: 5 },
  { key: 'noa-h11', clientId: C.noa, day: -20, hour: 19, pain: [back(3)] },
  { key: 'noa-h12', clientId: C.noa, day: -17, hour: 21, minute: 20, pain: [back(4)], note: 'Three hours in the car, needed a break halfway.' },
  { key: 'noa-h13', clientId: C.noa, day: -12, hour: 18, minute: 10, pain: [back(3)], note: 'Tied my shoes without thinking about it.' },
  { key: 'noa-h14', clientId: C.noa, day: -9, hour: 7, minute: 50, pain: [back(2)], note: 'Slept right through.' },
  { key: 'noa-h15', clientId: C.noa, day: -4, hour: 17, minute: 30, pain: [back(3)], note: 'Weeded for half an hour, then sat down for a bit.' },
  { key: 'noa-h16', clientId: C.noa, day: -1, hour: 18, minute: 20, pain: [back(2)], note: 'Gardened for an hour, only a little sore when bending down.', goal: 8 },

  { key: 'sage-h1', clientId: C.sage, day: -37, hour: 19, minute: 40, pain: [hip(5)], note: 'Hilly walk, slower on the way down.' },
  { key: 'sage-h2', clientId: C.sage, day: -23, hour: 20, pain: [hip(4)] },
  { key: 'sage-h3', clientId: C.sage, day: -9, hour: 18, minute: 30, pain: [hip(4)], note: 'Fine on the flat. The stairs at work still catch.', goal: 6 },

  { key: 'theo-h1', clientId: C.theo, day: -52, hour: 18, minute: 45, pain: [neckMid(4), head(4)], note: 'Eight hours at the screen, heavy head by the evening.' },
  { key: 'theo-h2', clientId: C.theo, day: -44, hour: 19, minute: 20, pain: [neckMid(4)] },
  { key: 'theo-h3', clientId: C.theo, day: -35, hour: 20, minute: 15, pain: [neckMid(3), head(2)], note: 'Raised the screen at work. Fewer stiff mornings.' },
  { key: 'theo-h4', clientId: C.theo, day: -25, hour: 18, minute: 30, pain: [neckMid(3)] },
  { key: 'theo-h5', clientId: C.theo, day: -13, hour: 19, pain: [neckMid(2), head(1)], note: 'Full week at the desk, hardly noticed it.', goal: 8 },
  { key: 'theo-h6', clientId: C.theo, day: -2, hour: 20, minute: 40, pain: [neckMid(1)], note: 'Worked all day and forgot to think about my neck.', goal: 9 },

  { key: 'elias-h1', clientId: C.elias, day: -54, hour: 19, minute: 50, pain: [calf(6)], note: 'Stopped after four kilometres, too tight.' },
  { key: 'elias-h2', clientId: C.elias, day: -40, hour: 8, minute: 40, pain: [calf(5)], note: 'Five easy kilometres.', goal: 4 },
  { key: 'elias-h3', clientId: C.elias, day: -26, hour: 20, minute: 10, pain: [calf(4)] },
  { key: 'elias-h4', clientId: C.elias, day: -16, hour: 9, minute: 5, pain: [calf(4)], note: 'Hills yesterday. Tight this morning, gone by lunch.' },

  { key: 'lena-h1', clientId: C.lena, day: -47, hour: 21, pain: blades(3, 3) },
  { key: 'lena-h2', clientId: C.lena, day: -36, hour: 22, minute: 5, pain: blades(5, 6), note: 'Deadline week.' },
  { key: 'lena-h3', clientId: C.lena, day: -26, hour: 19, minute: 10, pain: blades(3, 4) },
  { key: 'lena-h4', clientId: C.lena, day: -16, hour: 7, minute: 30, pain: blades(5, 6), note: 'Slept badly, tight on both sides.' },
  { key: 'lena-h5', clientId: C.lena, day: -8, hour: 20, minute: 20, pain: blades(3, 3), note: 'Quiet week. Much easier.' },
  { key: 'lena-h6', clientId: C.lena, day: -1, hour: 20, minute: 10, pain: blades(5, 6), note: 'Two late nights at the laptop. Tight on both sides again.' },

  { key: 'amina-h1', clientId: C.amina, day: -45, hour: 22, pain: [feet(6), calves(5)], note: 'Twelve hours on my feet.' },
  { key: 'amina-h2', clientId: C.amina, day: -35, hour: 9, minute: 15, pain: [feet(5)] },
  { key: 'amina-h3', clientId: C.amina, day: -25, hour: 23, minute: 10, pain: [feet(5), calves(4)], note: 'Double shift, burning by the end.', goal: 4 },
  { key: 'amina-h4', clientId: C.amina, day: -15, hour: 21, minute: 30, pain: [feet(3)] },
  { key: 'amina-h5', clientId: C.amina, day: -6, hour: 8, minute: 10, pain: [feet(3), calves(2)], note: 'Night shift, easier than last month.', goal: 7 },

  { key: 'ida-h1', clientId: C.ida, day: -12, hour: 12, minute: 30, pain: [swim(4)], note: 'Swam twenty lengths, slow.' },
  { key: 'clara-h1', clientId: C.clara, day: -7, hour: 18, minute: 15, pain: [neckRight(4)], note: 'Painted the ceiling at the weekend.' },
  { key: 'yuki-h1', clientId: C.yuki, day: -11, hour: 20, minute: 45, pain: [midBack(5)] },
  { key: 'oskar-h1', clientId: C.oskar, day: -9, hour: 17, pain: [knee(4)], note: 'Took the bicycle out for the first time this month.' },
]

export const VISITS: readonly VisitSpec[] = [
  // Mira is placed first, so her visits always get the times they ask for.
  { key: 'mira-v1', clientId: C.mira, therapistId: W, day: -42, actual: 66, sessionType: 'First visit', arrival: [shoulder(5), neck(3)], stiffness: [['shoulder:left', 7]], rom: [turn('left', 55), raise('left', 140)], followUp: { response: 1, pain: [shoulder(4)] }, goal: 4 },
  { key: 'mira-v2', clientId: C.mira, therapistId: P, day: -35, actual: 70, arrival: [shoulder(6)], stiffness: [['shoulder:left', 7]], rom: [turn('left', 58), raise('left', 145)], followUp: { response: 1, pain: [shoulder(4)] } },
  { key: 'mira-v3', clientId: C.mira, therapistId: W, day: -28, actual: 64, arrival: [shoulder(5), neck(2)], stiffness: [['shoulder:left', 6]], rom: [turn('left', 60), raise('left', 150)], followUp: { response: 0, pain: [shoulder(5)] }, goal: 5 },
  { key: 'mira-v4', clientId: C.mira, therapistId: P, day: -21, actual: 68, confirm: [{ observationKey: 'mira-h2', area: 'shoulder:left' }], stiffness: [['shoulder:left', 6]], rom: [turn('left', 57), raise('left', 148)] },
  { key: 'mira-v5', clientId: C.mira, therapistId: P, day: -14, actual: 72, arrival: [shoulder(6), neck(3)], stiffness: [['shoulder:left', 7]], rom: [turn('left', 55), raise('left', 142)], followUp: { response: 0, pain: [shoulder(5)] }, goal: 5 },
  { key: 'mira-v6', clientId: C.mira, therapistId: P, day: -7, actual: 65, arrival: [shoulder(6)], stiffness: [['shoulder:left', 7]], rom: [turn('left', 52), raise('left', 140)], followUp: { response: 0, pain: [shoulder(5)], note: 'Looser for an evening, then back to the same.' }, goal: 4 },

  { key: 'noa-v1', clientId: C.noa, therapistId: P, day: -68, hour: 14, duration: 90, sessionType: 'First visit', arrival: [back(7)], stiffness: [['lower_back:centre', 8]], rom: [bend(28)], followUp: { response: 1, pain: [back(6)] }, goal: 2 },
  { key: 'noa-v2', clientId: C.noa, therapistId: P, day: -60, hour: 14, duration: 90, actual: 95, arrival: [back(6)], stiffness: [['lower_back:centre', 7]], rom: [bend(32)], followUp: { response: 1, pain: [back(5)] }, goal: 3 },
  { key: 'noa-v3', clientId: C.noa, therapistId: P, day: -51, hour: 14, duration: 90, arrival: [back(5)], stiffness: [['lower_back:centre', 6]], rom: [bend(38)], followUp: { response: 1, pain: [back(4)], note: 'Slept better than I have in weeks.' }, goal: 4 },
  { key: 'noa-v4', clientId: C.noa, therapistId: P, day: -42, hour: 14, duration: 90, actual: 96, arrival: [back(4)], stiffness: [['lower_back:centre', 5]], rom: [bend(43)], goal: 5 },
  { key: 'noa-v5', clientId: C.noa, therapistId: P, day: -33, hour: 14, duration: 90, actual: 98, arrival: [back(6)], stiffness: [['lower_back:centre', 7]], rom: [bend(34)], followUp: { response: 1, pain: [back(5)] }, goal: 3 },
  { key: 'noa-v6', clientId: C.noa, therapistId: P, day: -24, hour: 14, duration: 90, arrival: [back(4)], stiffness: [['lower_back:centre', 5]], rom: [bend(45)], followUp: { response: 2, pain: [back(3)] }, goal: 6 },
  { key: 'noa-v7', clientId: C.noa, therapistId: P, day: -15, hour: 14, duration: 90, actual: 94, arrival: [back(3)], stiffness: [['lower_back:centre', 4]], rom: [bend(50)], followUp: { response: 0, pain: [back(3)] }, goal: 6 },
  { key: 'noa-v8', clientId: C.noa, therapistId: P, day: -6, hour: 14, duration: 90, arrival: [back(3)], stiffness: [['lower_back:centre', 3]], rom: [bend(55)], followUp: { response: 1, pain: [back(2)] }, goal: 7 },

  { key: 'sage-v1', clientId: C.sage, therapistId: W, day: -44, duration: 45, sessionType: 'First visit', arrival: [hip(5)], stiffness: [['hip:right', 6]], followUp: { response: 0, pain: [hip(5)] }, goal: 5 },
  { key: 'sage-v2', clientId: C.sage, therapistId: W, day: -30, duration: 45, actual: 49, arrival: [hip(5)], stiffness: [['hip:right', 5]], followUp: { response: 1, pain: [hip(4)] }, goal: 5 },
  { key: 'sage-v3', clientId: C.sage, therapistId: W, day: -16, duration: 45, arrival: [hip(5)], stiffness: [['hip:right', 5]], followUp: { response: 1, pain: [hip(4)] }, goal: 6 },
  { key: 'sage-v4', clientId: C.sage, therapistId: W, day: -2, duration: 45, arrival: [hip(4)], stiffness: [['hip:right', 4]], followUp: { response: 1, pain: [hip(3)] }, goal: 7 },

  { key: 'theo-v1', clientId: C.theo, therapistId: P, day: -55, hour: 16, sessionType: 'First visit', arrival: [neckMid(5), head(4)], stiffness: [['neck:centre', 7]], rom: [turn('right', 50)], followUp: { response: 1, pain: [neckMid(4)] }, goal: 4 },
  { key: 'theo-v2', clientId: C.theo, therapistId: P, day: -48, hour: 16, arrival: [neckMid(5), head(3)], stiffness: [['neck:centre', 6]], rom: [turn('right', 54)], followUp: { response: 1, pain: [neckMid(4)] }, goal: 5 },
  { key: 'theo-v3', clientId: C.theo, therapistId: P, day: -39, hour: 16, actual: 65, arrival: [neckMid(4), head(3)], stiffness: [['neck:centre', 5]], rom: [turn('right', 61)], followUp: { response: 0, pain: [neckMid(4)] }, goal: 6 },
  { key: 'theo-v4', clientId: C.theo, therapistId: P, day: -30, hour: 16, arrival: [neckMid(3), head(2)], stiffness: [['neck:centre', 4]], rom: [turn('right', 66)], followUp: { response: 2, pain: [neckMid(2)] }, goal: 7 },
  { key: 'theo-v5', clientId: C.theo, therapistId: P, day: -19, hour: 16, arrival: [neckMid(2), head(1)], stiffness: [['neck:centre', 3]], rom: [turn('right', 71)], followUp: { response: 1, pain: [neckMid(2)] }, goal: 8 },
  { key: 'theo-v6', clientId: C.theo, therapistId: P, day: -8, hour: 16, arrival: [neckMid(1)], stiffness: [['neck:centre', 2]], rom: [turn('right', 74)], followUp: { response: 1, pain: [neckMid(1)] }, goal: 9 },

  { key: 'elias-v1', clientId: C.elias, therapistId: W, day: -61, hour: 15, sessionType: 'First visit', arrival: [calf(6)], stiffness: [['calf:right', 7]], followUp: { response: 1, pain: [calf(5)] }, goal: 2 },
  { key: 'elias-v2', clientId: C.elias, therapistId: W, day: -47, hour: 15, actual: 66, arrival: [calf(6)], stiffness: [['calf:right', 6]], followUp: { response: 1, pain: [calf(5)] }, goal: 3 },
  { key: 'elias-v3', clientId: C.elias, therapistId: W, day: -33, hour: 15, arrival: [calf(5)], stiffness: [['calf:right', 5]], followUp: { response: 0, pain: [calf(5)] }, goal: 4 },
  { key: 'elias-v4', clientId: C.elias, therapistId: W, day: -20, hour: 15, arrival: [calf(4)], stiffness: [['calf:right', 5]], followUp: { response: 1, pain: [calf(3)] }, goal: 5 },
  { key: 'elias-v5', clientId: C.elias, therapistId: W, day: -12, hour: 15, arrival: [calf(3)], stiffness: [['calf:right', 4]], followUp: { response: 1, pain: [calf(3)], note: 'Ran six kilometres, no stop.' }, goal: 6 },

  { key: 'lena-v1', clientId: C.lena, therapistId: P, day: -52, hour: 12, sessionType: 'First visit', arrival: blades(4, 4), stiffness: [['shoulder_blade:left', 5], ['shoulder_blade:right', 5]], followUp: { response: 1, pain: blades(3, 3) } },
  { key: 'lena-v2', clientId: C.lena, therapistId: W, day: -41, hour: 12, arrival: blades(5, 6), stiffness: [['shoulder_blade:left', 6], ['shoulder_blade:right', 7]], followUp: { response: 1, pain: blades(4, 5) } },
  { key: 'lena-v3', clientId: C.lena, therapistId: P, day: -32, hour: 12, actual: 64, arrival: blades(3, 3), stiffness: [['shoulder_blade:left', 4], ['shoulder_blade:right', 4]], followUp: { response: 0, pain: blades(3, 3) } },
  { key: 'lena-v4', clientId: C.lena, therapistId: W, day: -21, hour: 12, arrival: blades(4, 5), stiffness: [['shoulder_blade:left', 5], ['shoulder_blade:right', 6]] },
  { key: 'lena-v5', clientId: C.lena, therapistId: W, day: -13, hour: 12, arrival: blades(4, 4), stiffness: [['shoulder_blade:left', 5], ['shoulder_blade:right', 5]], followUp: { response: 1, pain: blades(3, 3) } },
  { key: 'lena-v6', clientId: C.lena, therapistId: P, day: -4, hour: 12, arrival: blades(3, 3), stiffness: [['shoulder_blade:left', 4], ['shoulder_blade:right', 4]], followUp: { response: 1, pain: blades(2, 3) } },

  { key: 'amina-v1', clientId: C.amina, therapistId: W, day: -49, hour: 13, duration: 75, sessionType: 'First visit', arrival: [feet(6), calves(5)], stiffness: [['calf:left', 6], ['calf:right', 6]], followUp: { response: 1, pain: [feet(5)] }, goal: 3 },
  { key: 'amina-v2', clientId: C.amina, therapistId: W, day: -39, hour: 13, duration: 75, actual: 80, arrival: [feet(5), calves(4)], stiffness: [['calf:left', 6], ['calf:right', 5]], followUp: { response: 1, pain: [feet(4)] }, goal: 4 },
  { key: 'amina-v3', clientId: C.amina, therapistId: W, day: -29, hour: 13, duration: 75, arrival: [feet(5), calves(4)], stiffness: [['calf:left', 5], ['calf:right', 5]], followUp: { response: 0, pain: [feet(5)] }, goal: 4 },
  { key: 'amina-v4', clientId: C.amina, therapistId: W, day: -18, hour: 13, duration: 75, arrival: [feet(4), calves(3)], stiffness: [['calf:left', 4], ['calf:right', 4]], followUp: { response: 1, pain: [feet(3)] }, goal: 6 },
  { key: 'amina-v5', clientId: C.amina, therapistId: W, day: -11, hour: 13, duration: 75, actual: 79, arrival: [feet(3), calves(2)], stiffness: [['calf:left', 4], ['calf:right', 3]], followUp: { response: 1, pain: [feet(3)] }, goal: 7 },
  { key: 'amina-v6', clientId: C.amina, therapistId: W, day: -3, hour: 13, duration: 75, arrival: [feet(2), calves(2)], stiffness: [['calf:left', 3], ['calf:right', 3]], followUp: { response: 2, pain: [feet(2)], note: 'Straight into a long shift and still fine.' }, goal: 8 },

  // Regulars with a light record fill the calendar.
  { key: 'ida-v1', clientId: C.ida, therapistId: P, day: -22, hour: 9, sessionType: 'First visit', arrival: [swim(5)], stiffness: [['shoulder:right', 6]], rom: [raise('right', 128)], followUp: { response: 1, pain: [swim(4)] } },
  { key: 'ida-v2', clientId: C.ida, therapistId: P, day: -15, hour: 12, arrival: [swim(4)], stiffness: [['shoulder:right', 5]], rom: [raise('right', 136)], followUp: { response: 1, pain: [swim(4)] } },
  { key: 'ida-v3', clientId: C.ida, therapistId: P, day: -8, hour: 12, actual: 64, arrival: [swim(4)], stiffness: [['shoulder:right', 4]], rom: [raise('right', 144)], followUp: { response: 1, pain: [swim(3)] } },
  { key: 'ida-v4', clientId: C.ida, therapistId: P, day: 0, hour: 9, arrival: [swim(3)], stiffness: [['shoulder:right', 4]], rom: [raise('right', 150)] },

  { key: 'marek-v1', clientId: C.marek, therapistId: P, day: -26, hour: 11, duration: 75, sessionType: 'First visit', arrival: [blade(6)], stiffness: [['shoulder_blade:left', 6]], followUp: { response: 1, pain: [blade(5)] } },
  { key: 'marek-v2', clientId: C.marek, therapistId: P, day: -19, hour: 11, duration: 75, arrival: [blade(5)], stiffness: [['shoulder_blade:left', 5]] },
  { key: 'marek-v3', clientId: C.marek, therapistId: W, day: -12, hour: 11, duration: 75, actual: 80, arrival: [blade(4)], stiffness: [['shoulder_blade:left', 5]], followUp: { response: 1, pain: [blade(4)] } },
  { key: 'marek-v4', clientId: C.marek, therapistId: P, day: -5, hour: 11, duration: 75, arrival: [blade(4)], stiffness: [['shoulder_blade:left', 4]] },

  { key: 'ruben-v1', clientId: C.ruben, therapistId: P, day: -26, hour: 9.5, sessionType: 'First visit', arrival: [backRight(4)], stiffness: [['lower_back:right', 5]], rom: [bend(46)], followUp: { response: 0, pain: [backRight(4)] } },
  { key: 'ruben-v2', clientId: C.ruben, therapistId: P, day: -19, hour: 9.5, arrival: [backRight(5)], stiffness: [['lower_back:right', 5]], rom: [bend(44)], followUp: { response: 1, pain: [backRight(4)] } },
  { key: 'ruben-v3', clientId: C.ruben, therapistId: P, day: -12, hour: 9.5, arrival: [backRight(4)], stiffness: [['lower_back:right', 4]], rom: [bend(47)], followUp: { response: 0, pain: [backRight(4)] } },
  { key: 'ruben-v4', clientId: C.ruben, therapistId: P, day: -5, hour: 9.5, arrival: [backRight(4)], stiffness: [['lower_back:right', 4]], rom: [bend(48)] },

  { key: 'clara-v1', clientId: C.clara, therapistId: W, day: -26, hour: 10, sessionType: 'First visit', arrival: [neckRight(3)], stiffness: [['neck:right', 5]], rom: [turn('right', 62)], followUp: { response: 1, pain: [neckRight(2)] } },
  { key: 'clara-v2', clientId: C.clara, therapistId: P, day: -11, hour: 15, arrival: [neckRight(3)], stiffness: [['neck:right', 4]], rom: [turn('right', 64)], followUp: { response: 0, pain: [neckRight(3)] } },
  { key: 'clara-v3', clientId: C.clara, therapistId: P, day: -2, hour: 15, arrival: [neckRight(4)], stiffness: [['neck:right', 5]], rom: [turn('right', 60)], followUp: { response: -1, pain: [neckRight(5)], note: 'Sore this morning, more than before the visit.' } },

  { key: 'tilda-v1', clientId: C.tilda, therapistId: P, day: -25, hour: 13.5, sessionType: 'First visit', arrival: [glute(5)], stiffness: [['glute:left', 6]], rom: [bend(41)], followUp: { response: 1, pain: [glute(4)] } },
  { key: 'tilda-v2', clientId: C.tilda, therapistId: P, day: -11, hour: 13.5, arrival: [glute(4)], stiffness: [['glute:left', 5]], rom: [bend(47)], followUp: { response: 1, pain: [glute(3)] } },
  { key: 'tilda-v3', clientId: C.tilda, therapistId: P, day: -4, hour: 13.5, arrival: [glute(3)], stiffness: [['glute:left', 4]], rom: [bend(51)], followUp: { response: 1, pain: [glute(3)] } },

  { key: 'yuki-v1', clientId: C.yuki, therapistId: W, day: -23, hour: 9.5, sessionType: 'First visit', arrival: [midBack(6)], stiffness: [['mid_back:centre', 6]], followUp: { response: 1, pain: [midBack(5)] } },
  { key: 'yuki-v2', clientId: C.yuki, therapistId: W, day: -16, hour: 9.5, arrival: [midBack(5)], stiffness: [['mid_back:centre', 5]], followUp: { response: 1, pain: [midBack(4)] } },
  { key: 'yuki-v3', clientId: C.yuki, therapistId: W, day: -9, hour: 9.5, actual: 63, arrival: [midBack(4)], stiffness: [['mid_back:centre', 5]], followUp: { response: 1, pain: [midBack(3)] } },
  { key: 'yuki-v4', clientId: C.yuki, therapistId: W, day: 0, hour: 9.5, arrival: [midBack(3)], stiffness: [['mid_back:centre', 4]] },

  { key: 'oskar-v1', clientId: C.oskar, therapistId: W, day: -26, hour: 13.5, sessionType: 'First visit', arrival: [knee(4)], stiffness: [['knee:left', 5]], followUp: { response: 1, pain: [knee(3)] } },
  { key: 'oskar-v2', clientId: C.oskar, therapistId: W, day: -19, hour: 13.5, arrival: [knee(4)], stiffness: [['knee:left', 5]], followUp: { response: 0, pain: [knee(4)] } },
  { key: 'oskar-v3', clientId: C.oskar, therapistId: W, day: -12, hour: 13.5, arrival: [knee(3)], stiffness: [['knee:left', 4]], followUp: { response: 1, pain: [knee(3)] } },
  { key: 'oskar-v4', clientId: C.oskar, therapistId: W, day: -5, hour: 13.5, arrival: [knee(3)], stiffness: [['knee:left', 4]] },

  { key: 'henrik-v1', clientId: C.henrik, therapistId: P, day: -20, hour: 11.5, duration: 90, sessionType: 'First visit', arrival: [hipLeft(4)], stiffness: [['hip:left', 6]], followUp: { response: 1, pain: [hipLeft(3)] } },
  { key: 'henrik-v2', clientId: C.henrik, therapistId: P, day: -13, hour: 11.5, duration: 90, arrival: [hipLeft(4)], stiffness: [['hip:left', 5]], followUp: { response: 0, pain: [hipLeft(4)] } },
  { key: 'henrik-v3', clientId: C.henrik, therapistId: P, day: -6, hour: 11.5, duration: 90, arrival: [hipLeft(4)], stiffness: [['hip:left', 5]], followUp: { response: 1, pain: [hipLeft(3)] } },

  { key: 'dario-v1', clientId: C.dario, therapistId: P, day: -18, hour: 15, sessionType: 'First visit', arrival: [forearm(5)], stiffness: [['forearm:right', 6]], followUp: { response: 1, pain: [forearm(4)] } },
  { key: 'dario-v2', clientId: C.dario, therapistId: P, day: -11, hour: 15, actual: 64, arrival: [forearm(4)], stiffness: [['forearm:right', 5]], followUp: { response: 1, pain: [forearm(3)] } },
  { key: 'dario-v3', clientId: C.dario, therapistId: P, day: -4, hour: 15, arrival: [forearm(3)], stiffness: [['forearm:right', 4]], followUp: { response: 1, pain: [forearm(3)] } },

  { key: 'kofi-v1', clientId: C.kofi, therapistId: P, day: -17, hour: 9.5, sessionType: 'First visit', arrival: [upperBack(5)], stiffness: [['upper_back:centre', 6]], followUp: { response: 1, pain: [upperBack(4)] } },
  { key: 'kofi-v2', clientId: C.kofi, therapistId: P, day: -10, hour: 9.5, arrival: [upperBack(4)], stiffness: [['upper_back:centre', 5]], followUp: { response: 1, pain: [upperBack(3)] } },
  { key: 'kofi-v3', clientId: C.kofi, therapistId: P, day: -3, hour: 9.5, arrival: [upperBack(3)], stiffness: [['upper_back:centre', 4]], followUp: { response: 0, pain: [upperBack(3)] } },

  { key: 'petra-v1', clientId: C.petra, therapistId: P, day: -15, hour: 13.5, duration: 75, sessionType: 'First visit', arrival: [neck(4)], stiffness: [['neck:left', 5]], followUp: { response: 1, pain: [neck(3)] } },
  { key: 'petra-v2', clientId: C.petra, therapistId: P, day: -8, hour: 13.5, duration: 75, arrival: [neck(4)], stiffness: [['neck:left', 5]], followUp: { response: 0, pain: [neck(4)] } },
  { key: 'petra-v3', clientId: C.petra, therapistId: P, day: -1, hour: 13.5, duration: 75, arrival: [neck(3)], stiffness: [['neck:left', 4]] },

  { key: 'anouk-v1', clientId: C.anouk, therapistId: W, day: -20, hour: 14.5, sessionType: 'First visit', arrival: [shin(5)], stiffness: [['shin:left', 5]], followUp: { response: 1, pain: [shin(4)] } },
  { key: 'anouk-v2', clientId: C.anouk, therapistId: W, day: -13, hour: 14.5, arrival: [shin(4)], stiffness: [['shin:left', 5]], followUp: { response: 0, pain: [shin(4)] } },
  { key: 'anouk-v3', clientId: C.anouk, therapistId: W, day: -6, hour: 14.5, arrival: [shin(3)], stiffness: [['shin:left', 4]], followUp: { response: 1, pain: [shin(2)] } },

  { key: 'bruno-v1', clientId: C.bruno, therapistId: W, day: -19, hour: 15.5, duration: 75, sessionType: 'First visit', arrival: [kneeRight(4)], stiffness: [['knee:right', 5]], followUp: { response: 0, pain: [kneeRight(4)] } },
  { key: 'bruno-v2', clientId: C.bruno, therapistId: W, day: -12, hour: 15.5, duration: 75, arrival: [kneeRight(4)], stiffness: [['knee:right', 5]], followUp: { response: 1, pain: [kneeRight(3)] } },
  { key: 'bruno-v3', clientId: C.bruno, therapistId: W, day: -5, hour: 15.5, duration: 75, arrival: [kneeRight(4)], stiffness: [['knee:right', 4]], followUp: { response: 1, pain: [kneeRight(3)] } },

  { key: 'greta-v1', clientId: C.greta, therapistId: W, day: -18, hour: 14, sessionType: 'First visit', arrival: [hand(5)], stiffness: [['hand:right', 5]], followUp: { response: 1, pain: [hand(4)] } },
  { key: 'greta-v2', clientId: C.greta, therapistId: W, day: -11, hour: 14, actual: 63, arrival: [hand(4)], stiffness: [['hand:right', 5]], followUp: { response: 1, pain: [hand(3)] } },
  { key: 'greta-v3', clientId: C.greta, therapistId: W, day: -4, hour: 14, arrival: [hand(3)], stiffness: [['hand:right', 4]], followUp: { response: 1, pain: [hand(3)] } },

  { key: 'mateo-v1', clientId: C.mateo, therapistId: W, day: -16, hour: 10, sessionType: 'First visit', arrival: [backLeft(4)], stiffness: [['lower_back:left', 6]], followUp: { response: 1, pain: [backLeft(3)] } },
  { key: 'mateo-v2', clientId: C.mateo, therapistId: W, day: -9, hour: 10, arrival: [backLeft(3)], stiffness: [['lower_back:left', 5]], followUp: { response: 1, pain: [backLeft(3)] } },
  { key: 'mateo-v3', clientId: C.mateo, therapistId: W, day: -2, hour: 10, arrival: [backLeft(3)], stiffness: [['lower_back:left', 4]], followUp: { response: 1, pain: [backLeft(2)] } },

  { key: 'tobias-v1', clientId: C.tobias, therapistId: W, day: -22, hour: 10.5, duration: 90, sessionType: 'First visit', arrival: [thigh(6)], stiffness: [['thigh_back:left', 7]], followUp: { response: 1, pain: [thigh(5)] } },
  { key: 'tobias-v2', clientId: C.tobias, therapistId: W, day: -15, hour: 10.5, duration: 90, arrival: [thigh(5)], stiffness: [['thigh_back:left', 6]], followUp: { response: 1, pain: [thigh(4)] } },
  { key: 'tobias-v3', clientId: C.tobias, therapistId: W, day: -8, hour: 10.5, duration: 90, arrival: [thigh(4)], stiffness: [['thigh_back:left', 5]], followUp: { response: 1, pain: [thigh(3)] } },
  { key: 'tobias-v4', clientId: C.tobias, therapistId: W, day: -1, hour: 10.5, duration: 90, arrival: [thigh(3)], stiffness: [['thigh_back:left', 4]] },
]

export const GOALS: readonly GoalSpec[] = [
  { id: 'goal-mira-reverse', clientId: C.mira, wording: 'Turn to look behind the car without pain', area: 'shoulder:left', status: 'active', since: 'mira-v1' },
  { id: 'goal-noa-garden', clientId: C.noa, wording: 'Garden for an hour without stopping', area: 'lower_back:centre', status: 'active', since: 'noa-v1' },
  { id: 'goal-sage-stairs', clientId: C.sage, wording: 'Take the stairs without holding on', area: 'hip:right', status: 'active', since: 'sage-v1' },
  { id: 'goal-theo-desk', clientId: C.theo, wording: 'Work a full day without a stiff neck', area: 'neck:centre', status: 'achieved', since: 'theo-v1' },
  { id: 'goal-elias-run', clientId: C.elias, wording: 'Run ten kilometres without stopping', area: 'calf:right', status: 'active', since: 'elias-v1' },
  { id: 'goal-amina-shift', clientId: C.amina, wording: 'Get through a double shift on my feet', area: 'foot:left', status: 'active', since: 'amina-v1' },
]

/**
 * Seeded in this order. The first five anchor the walkthrough; the rest fill two weeks of working days.
 * Everyone but Lena comes once a week: Wassana's regulars five of her working days apart, Pratana's six.
 * A pair stays under ten days apart, so the spacing also holds when one comes round again two weeks on.
 */
export const BOOKINGS: readonly BookingSpec[] = [
  { id: 'appointment-noa-today', clientId: C.noa, therapistId: P, duration: 90, at: { soon: true } },
  { id: 'appointment-mira-tomorrow', clientId: C.mira, therapistId: W, duration: 60, at: { day: 1, minutes: 10 * 60 } },
  { id: 'appointment-mira-next-week', clientId: C.mira, therapistId: P, duration: 60, at: { day: 6, minutes: 14 * 60 } },
  { id: 'appointment-noa-next-week', clientId: C.noa, therapistId: P, duration: 90, at: { day: 7, minutes: 9 * 60 + 30 } },
  { id: 'appointment-sage-later', clientId: C.sage, therapistId: W, duration: 45, at: { day: 3, minutes: 15 * 60 } },

  { id: 'appointment-lena-day0', clientId: C.lena, therapistId: P, duration: 60, at: { afterNoa: 30 } },
  { id: 'appointment-jonas-day0', clientId: C.jonas, therapistId: P, duration: 75, sessionType: 'First visit', at: { afterNoa: 210 } },
  { id: 'appointment-theo-day0', clientId: C.theo, therapistId: P, duration: 60, at: { afterNoa: 300 } },
  { id: 'appointment-ruben-day1', clientId: C.ruben, therapistId: P, duration: 60, at: { workday: 1, minutes: 9 * 60 + 30 } },
  { id: 'appointment-henrik-day1', clientId: C.henrik, therapistId: P, duration: 90, at: { workday: 1, minutes: 11 * 60 + 30 } },
  { id: 'appointment-marek-day2', clientId: C.marek, therapistId: P, duration: 75, at: { workday: 2, minutes: 11 * 60 } },
  { id: 'appointment-tilda-day2', clientId: C.tilda, therapistId: P, duration: 60, at: { workday: 2, minutes: 13 * 60 + 30 } },
  { id: 'appointment-kofi-day3', clientId: C.kofi, therapistId: P, duration: 60, at: { workday: 3, minutes: 9 * 60 + 30 } },
  { id: 'appointment-dario-day3', clientId: C.dario, therapistId: P, duration: 60, at: { workday: 3, minutes: 15 * 60 } },
  { id: 'appointment-clara-day4', clientId: C.clara, therapistId: P, duration: 60, at: { workday: 4, minutes: 10 * 60 } },
  { id: 'appointment-lena-day4', clientId: C.lena, therapistId: P, duration: 60, at: { workday: 4, minutes: 12 * 60 } },
  { id: 'appointment-petra-day5', clientId: C.petra, therapistId: P, duration: 75, at: { workday: 5, minutes: 13 * 60 + 30 } },
  { id: 'appointment-ida-day6', clientId: C.ida, therapistId: P, duration: 60, at: { workday: 6, minutes: 11 * 60 } },
  { id: 'appointment-ruben-day7', clientId: C.ruben, therapistId: P, duration: 60, at: { workday: 7, minutes: 9 * 60 + 30 } },
  { id: 'appointment-henrik-day7', clientId: C.henrik, therapistId: P, duration: 90, at: { workday: 7, minutes: 14 * 60 + 30 } },
  { id: 'appointment-marek-day8', clientId: C.marek, therapistId: P, duration: 75, at: { workday: 8, minutes: 11 * 60 } },
  { id: 'appointment-tilda-day8', clientId: C.tilda, therapistId: P, duration: 60, at: { workday: 8, minutes: 13 * 60 + 30 } },
  { id: 'appointment-kofi-day9', clientId: C.kofi, therapistId: P, duration: 60, at: { workday: 9, minutes: 14 * 60 + 30 } },
  { id: 'appointment-dario-day9', clientId: C.dario, therapistId: P, duration: 60, at: { workday: 9, minutes: 15 * 60 } },
  { id: 'appointment-lena-day10', clientId: C.lena, therapistId: P, duration: 60, at: { workday: 10, minutes: 12 * 60 } },
  { id: 'appointment-petra-day11', clientId: C.petra, therapistId: P, duration: 75, at: { workday: 11, minutes: 13 * 60 + 30 } },

  { id: 'appointment-elias-day0', clientId: C.elias, therapistId: W, duration: 60, at: { workday: 0, minutes: 11 * 60 } },
  { id: 'appointment-anouk-day0', clientId: C.anouk, therapistId: W, duration: 60, at: { workday: 0, minutes: 14 * 60 + 30 } },
  { id: 'appointment-bruno-day1', clientId: C.bruno, therapistId: W, duration: 75, at: { workday: 1, minutes: 13 * 60 } },
  { id: 'appointment-amina-day2', clientId: C.amina, therapistId: W, duration: 75, at: { workday: 2, minutes: 11 * 60 } },
  { id: 'appointment-greta-day2', clientId: C.greta, therapistId: W, duration: 60, at: { workday: 2, minutes: 14 * 60 } },
  { id: 'appointment-mateo-day3', clientId: C.mateo, therapistId: W, duration: 60, at: { workday: 3, minutes: 10 * 60 } },
  { id: 'appointment-tobias-day4', clientId: C.tobias, therapistId: W, duration: 90, at: { workday: 4, minutes: 10 * 60 + 30 } },
  { id: 'appointment-oskar-day4', clientId: C.oskar, therapistId: W, duration: 60, at: { workday: 4, minutes: 14 * 60 } },
  { id: 'appointment-elias-day5', clientId: C.elias, therapistId: W, duration: 60, at: { workday: 5, minutes: 11 * 60 } },
  { id: 'appointment-anouk-day5', clientId: C.anouk, therapistId: W, duration: 60, at: { workday: 5, minutes: 14 * 60 + 30 } },
  { id: 'appointment-yuki-day6', clientId: C.yuki, therapistId: W, duration: 60, at: { workday: 6, minutes: 9 * 60 + 30 } },
  { id: 'appointment-bruno-day6', clientId: C.bruno, therapistId: W, duration: 75, at: { workday: 6, minutes: 13 * 60 } },
  { id: 'appointment-amina-day7', clientId: C.amina, therapistId: W, duration: 75, at: { workday: 7, minutes: 11 * 60 } },
  { id: 'appointment-greta-day7', clientId: C.greta, therapistId: W, duration: 60, at: { workday: 7, minutes: 14 * 60 } },
  { id: 'appointment-mateo-day8', clientId: C.mateo, therapistId: W, duration: 60, at: { workday: 8, minutes: 10 * 60 } },
  { id: 'appointment-clara-day8', clientId: C.clara, therapistId: W, duration: 60, at: { workday: 8, minutes: 14 * 60 + 30 } },
  { id: 'appointment-tobias-day9', clientId: C.tobias, therapistId: W, duration: 90, at: { workday: 9, minutes: 10 * 60 + 30 } },
  { id: 'appointment-oskar-day9', clientId: C.oskar, therapistId: W, duration: 60, at: { workday: 9, minutes: 14 * 60 } },
]

export const NOTES: readonly NoteSpec[] = [
  { id: 'note-mira-private-1', clientId: C.mira, therapistId: W, after: 'mira-v3', minutes: 16, visibility: 'private', body: 'Prefers the room warmer. Side-lying on the left is uncomfortable; use the bolster.' },
  { id: 'note-mira-private-2', clientId: C.mira, therapistId: P, after: 'mira-v6', minutes: 5, visibility: 'private', body: 'Guarded on left rotation. Upper trapezius and levator scapulae tender; lighter pressure on the neck preferred.' },
  { id: 'note-mira-report-1', clientId: C.mira, therapistId: P, after: 'mira-v6', minutes: 10, visibility: 'report', body: 'Left shoulder discomfort has been reported at 5–6/10 at each of the last six visits, and left neck rotation has measured between 52° and 60°. The discomfort has continued between visits.' },
  { id: 'note-noa-private-1', clientId: C.noa, therapistId: P, after: 'noa-v5', minutes: 6, visibility: 'private', body: 'Flat pillow under the hips when lying face down. Give her time to sit up at the end.' },
  { id: 'note-lena-private-1', clientId: C.lena, therapistId: W, after: 'lena-v5', minutes: 4, visibility: 'private', body: 'Asks for a quiet session. Lighter pressure close to the spine.' },
  { id: 'note-elias-private-1', clientId: C.elias, therapistId: W, after: 'elias-v5', minutes: 5, visibility: 'private', body: 'Training for a ten kilometre race. Ask about distance this week before starting.' },
]
