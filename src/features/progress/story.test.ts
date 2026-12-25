import { describe, expect, it } from 'vitest'
import { thenNow, type AreaKey, type StiffnessAssessment, type TrendMeasure } from '@/domain/care'
import type { DayAfter, PainPoint } from './model'
import {
  arrange,
  course,
  dayAfterAnswer,
  entrySource,
  entryWhen,
  groupSides,
  headline,
  movementHeadline,
  painAnswer,
  rangeChoices,
  stiffnessFor,
  tracksHeadline,
  visitCount,
  type AnswerKey,
} from './story'

const DAY = 86_400_000
const NOW = new Date(2026, 10, 23, 8).getTime()
const plain = (text: string | undefined) => (text ?? '').replace(/\s/g, ' ')
const trend = (measure: TrendMeasure, ...values: number[]) => thenNow(measure, values.map((value, index) => ({ at: new Date(NOW - (values.length - index) * 7 * DAY).toISOString(), value, ...(measure === 'movement' ? { degrees: value } : {}) })))!

const point = (daysAgo: number, pain: number, extra: Partial<PainPoint> = {}): PainPoint => {
  const at = NOW - daysAgo * DAY
  const time = new Date(at).toISOString()
  return { key: `p${daysAgo}`, at, pain, observedAt: time, recordedAt: time, source: 'home', recordedBy: { role: 'client', id: 'c' }, visit: undefined, confirmations: [], ...extra } as PainPoint
}
const visit = (name: string) => ({ id: 'v', at: NOW - DAY, end: NOW - DAY, therapistId: 't', therapistName: name })

describe('the headline', () => {
  it('says where a score came from and where it is', () => {
    expect(plain(headline('Lower back', trend('pain', 7, 5, 2)))).toBe('Lower back, down from 7 to 2')
    expect(plain(headline('Bending forward', trend('movement', 28, 55)))).toBe('Bending forward, up from 28° to 55°')
  })

  it('calls no measurable change by its name, and keeps both numbers when they differ', () => {
    expect(headline('Stiffness', trend('stiffness', 7, 6, 7))).toBe('Stiffness, about the same at 7')
    expect(headline('Stiffness', trend('stiffness', 5, 4))).toBe('Stiffness, about the same, 5 then and 4 now')
  })

  it('claims no direction from a single entry', () => {
    expect(headline('Neck', trend('pain', 4))).toBe('Neck, 4 out of 10')
  })
})

describe('painAnswer', () => {
  it('reads the same series the curve draws', () => {
    expect(painAnswer('Lower back', [point(37, 7), point(20, 5), point(1, 2)])).toEqual({ headline: expect.stringMatching(/down\sfrom\s7\sto\s2$/), detail: expect.stringMatching(/^5 points lower since 17\sOctober$/) })
  })

  it('says it as plainly when pain rose', () => {
    const answer = painAnswer('Right shoulder blade', [point(20, 4), point(1, 6)])
    expect(plain(answer?.headline)).toBe('Right shoulder blade, up from 4 to 6')
    expect(answer?.detail).toMatch(/^2 points higher since/)
  })

  it('gives the spread instead of a change when there is none', () => {
    expect(plain(painAnswer('Left shoulder', [point(20, 5), point(10, 6), point(1, 5)])?.detail)).toBe('3 entries between 5 and 6 since 3 November')
    expect(plain(painAnswer('Left shoulder', [point(20, 5), point(1, 5)])?.detail)).toBe('2 entries all at 5 since 3 November')
    expect(plain(painAnswer('Left shoulder', [point(1, 5)])?.detail)).toBe('Recorded once, on 22 November')
    expect(painAnswer('Left shoulder', [])).toBeNull()
  })
})

describe('the other answers', () => {
  it('counts the measures, most first, and a change before none', () => {
    expect(tracksHeadline([trend('pain', 7, 2), trend('stiffness', 8, 3)])).toBe('Better on both')
    expect(tracksHeadline([trend('pain', 7, 2), trend('stiffness', 8, 3), trend('ease', 4, 4)])).toBe('Better on 2 of 3, about the same on 1')
    expect(tracksHeadline([trend('stiffness', 5, 4), trend('pain', 4, 6)])).toBe('Worse on 1 of 2, about the same on 1')
    // Nothing to compare with yet, so nothing is compared.
    expect(tracksHeadline([trend('pain', 4), trend('stiffness', 5)])).toBe('Recorded once so far')
  })

  it('counts the next day over the visits that got a reply, and tells the silence', () => {
    const rows = [1, 2, 0, null].map((response) => ({ visit: visit('Pratana'), response: response === null ? undefined : { response } })) as unknown as DayAfter[]
    expect(dayAfterAnswer(rows)?.headline).toBe('Better the next day after 2 of 3 visits')
    expect(plain(dayAfterAnswer(rows)?.detail)).toBe('About the same after 1, no reply after 1')
    expect(dayAfterAnswer(rows.slice(3))).toBeNull()
  })

  it('counts several movements', () => {
    const turn = { trend: trend('movement', 55, 52) }
    const bend = { trend: trend('movement', 28, 55) }
    expect(movementHeadline([bend, turn])).toBe('Further in 1 of 2 movements')
    expect(movementHeadline([turn, turn])).toBe('About the same in both movements')
  })
})

describe('course', () => {
  const went = (measure: TrendMeasure, ...values: number[]) => {
    const said = course(trend(measure, ...values), values, measure === 'ease' ? 'rating' : 'visit')
    return { went: plain(said.went), aside: said.aside && plain(said.aside) }
  }

  it('says how a change went, turns included, whichever way it goes', () => {
    expect(went('stiffness', 8, 7, 6, 3)).toEqual({ went: 'down over 4 visits', aside: 'Step by step' })
    expect(went('stiffness', 8, 7, 6, 5, 7, 5, 4, 3)).toEqual({ went: 'down over 8 visits', aside: 'One rise on the way' })
    expect(went('stiffness', 4, 5, 6)).toEqual({ went: 'up over 3 visits', aside: 'Step by step' })
    expect(went('movement', 28, 40, 35, 50, 45, 60)).toEqual({ went: 'further over 6 visits', aside: '2 dips on the way' })
    expect(went('ease', 7, 5, 6, 3)).toEqual({ went: 'harder over 4 ratings', aside: 'One rise on the way' })
  })

  it('counts a turn that takes several entries, with a pause in it, once', () => {
    expect(went('ease', 2, 5, 4, 4, 3, 8).aside).toBe('One dip on the way')
  })

  it('claims no way for no measurable change, but does not hide a detour', () => {
    expect(went('stiffness', 7, 6, 7)).toEqual({ went: 'about the same at all 3 visits', aside: 'Between 6 and 7' })
    expect(went('stiffness', 7, 7)).toEqual({ went: 'about the same at both visits', aside: '7 each time' })
    expect(went('movement', 55, 52)).toEqual({ went: 'about the same at both visits', aside: 'Between 52° and 55°' })
    expect(went('stiffness', 5, 8, 5)).toEqual({ went: 'back near where it began', aside: 'Between 5 and 8 over 3 visits' })
  })

  it('makes no story of one or two entries, and counts visits, not measurements', () => {
    expect(went('stiffness', 5)).toEqual({ went: 'recorded once', aside: null })
    expect(went('stiffness', 8, 5)).toEqual({ went: 'down over 2 visits', aside: null })
    expect(course(trend('stiffness', 8, 5), [8, 5], 'visit', 1).went).toBe('down within one visit')
    expect(visitCount([{ recordedAt: '2026-11-02T09:00:00Z' }, { recordedAt: '2026-11-02T10:10:00Z' }, { recordedAt: '2026-11-09T09:00:00Z' }])).toBe(2)
  })
})

describe('one entry in a line', () => {
  it('says who recorded it and where, for either reader', () => {
    expect(entrySource(point(1, 4), 'client', 'You')).toBe('You logged this at home')
    expect(entrySource(point(1, 4, { source: 'session', visit: visit('Pratana') }), 'client', 'Pratana')).toBe('Pratana recorded this during your visit')
    expect(entrySource(point(1, 4, { source: 'follow_up', visit: visit('Pratana') }), 'therapist', 'Noa')).toBe('Noa replied the day after seeing Pratana')
    expect(entrySource(point(1, 4, { source: 'arrival', visit: visit('Pratana') }), 'therapist', 'Noa')).toBe('Noa recorded this on arrival, with Pratana')
  })

  it('leaves the recorder out when the record does not know one', () => {
    expect(entrySource(point(1, 4), 'therapist', null)).not.toMatch(/undefined|null/)
  })

  it('says how old the latest entry is, and only the date of any other', () => {
    expect(plain(entryWhen(NOW - 13 * DAY, true, NOW))).toBe('Latest entry, 13 days ago, Tue 10 Nov')
    expect(plain(entryWhen(NOW - 13 * DAY, false, NOW))).toMatch(/^Tue 10 Nov at /)
  })
})

describe('groupSides', () => {
  const areas: AreaKey[] = ['foot:left', 'calf:left', 'foot:right', 'calf:right']

  it('tells both sides as one story only when they were recorded alike', () => {
    expect(groupSides(areas, () => 'same').map((group) => group.areas.length)).toEqual([2, 2])
    expect(groupSides(areas, (area) => area).map((group) => group.areas.length)).toEqual([1, 1, 1, 1])
  })

  it('shows the stiffness of the area being told, or the one assessed most', () => {
    const item = (area: string, day: number) => ({ area, recordedAt: new Date(NOW - day * DAY).toISOString(), stiffness: 5 }) as StiffnessAssessment
    const items = [item('calf:left', 9), item('neck:left', 8), item('neck:left', 2)]
    expect(stiffnessFor(items, ['calf:left' as AreaKey])?.group.key).toBe('calf:left')
    expect(stiffnessFor(items, ['shoulder:left' as AreaKey])?.group.key).toBe('neck:left')
    expect(stiffnessFor([], ['calf:left' as AreaKey])).toBeNull()
  })
})

describe('rangeChoices', () => {
  it('offers only the ranges that would leave something out', () => {
    expect(rangeChoices(NOW - 10 * DAY, NOW)).toEqual(['all'])
    expect(rangeChoices(NOW - 40 * DAY, NOW)).toEqual(['all', 'days30'])
    expect(rangeChoices(NOW - 120 * DAY, NOW)).toEqual(['all', 'days90', 'days30'])
    expect(rangeChoices(undefined, NOW)).toEqual(['all'])
  })
})

describe('arrange', () => {
  const keys: AnswerKey[] = ['tracks', 'response', 'stiffness', 'goals', 'movement']
  const subsets = Array.from({ length: 2 ** keys.length }, (_, mask) => keys.filter((_, bit) => mask & (1 << bit)))

  it('never loses an answer and never leaves half a row empty', () => {
    for (const present of subsets) {
      for (const movements of [1, 2, 3]) {
        const placed = arrange(new Set(present), movements)
        expect(placed.map(({ key }) => key).sort()).toEqual([...present].sort())
        let column = 0
        for (const { wide } of placed) {
          if (wide) expect({ present, movements, column }).toEqual({ present, movements, column: 0 })
          else column = (column + 1) % 2
        }
        expect({ present, movements, column }).toEqual({ present, movements, column: 0 })
      }
    }
  })

  it('stands one movement beside the tracks and gives several a row of their own', () => {
    const all = new Set(keys)
    expect(arrange(all, 1).slice(0, 2)).toEqual([{ key: 'tracks', wide: false }, { key: 'movement', wide: false }])
    expect(arrange(all, 2).slice(0, 2)).toEqual([{ key: 'tracks', wide: true }, { key: 'movement', wide: true }])
  })
})
