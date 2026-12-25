import { describe, expect, it } from 'vitest'
import { attentionText, changeAmount, changePhrase, parseAreaKey, type AreaKey, type CareObservation } from '@/domain/care'
import { zonedTimeToUtc } from '@/features/visits/slots'
import { PRACTICE_TIME_ZONE } from '@/lib/formatting/time'
import { createDemoState, DEMO_CLIENT_IDS, DEMO_THERAPIST_IDS } from './fixtures'
import type { DemoState } from './model'
import { areaStory, clientSummary, mainArea, practiceOverview, practiceWords } from './selectors'

const { mira, noa, sage, theo, elias, lena, amina, jonas } = DEMO_CLIENT_IDS
const now = zonedTimeToUtc('2026-11-23', 8 * 60 + 30, PRACTICE_TIME_ZONE)
const state = createDemoState(new Date(now))
const summary = (clientId: string, from: DemoState = state) => {
  const found = clientSummary(from, clientId, now)
  if (!found) throw new Error(`No summary for ${clientId}`)
  return found
}

describe('clientSummary', () => {
  it('tells each story in one line', () => {
    const line = (clientId: string) => {
      const { areaLabel, trend, attention } = summary(clientId)
      return [areaLabel, trend && changePhrase(trend), attention && attentionText(attention)]
    }
    expect({ noa: line(noa), theo: line(theo), amina: line(amina), sage: line(sage), mira: line(mira), elias: line(elias), lena: line(lena), jonas: line(jonas) }).toMatchInlineSnapshot(`
      {
        "amina": [
          "Ankles and feet",
          "Down from 6 to 2",
          null,
        ],
        "elias": [
          "Right calf",
          "Down from 6 to 3",
          "No entries for 10 days, with a visit coming up",
        ],
        "jonas": [
          null,
          null,
          null,
        ],
        "lena": [
          "Right shoulder blade",
          "Up from 4 to 6",
          "Right shoulder blade recorded at 6, 3 points higher than at the last visit",
        ],
        "mira": [
          "Left shoulder",
          "About the same",
          "Left shoulder recorded at 5 or higher at each of the last 6 visits. Consider review.",
        ],
        "noa": [
          "Lower back",
          "Down from 7 to 2",
          null,
        ],
        "sage": [
          "Right hip",
          "Down from 5 to 3",
          null,
        ],
        "theo": [
          "Neck",
          "Down from 5 to 1",
          null,
        ],
      }
    `)
  })

  it('counts completed visits, finds the next one with any therapist and the last recorded entry', () => {
    const { visitCount, nextVisit, lastRecordedAt } = summary(mira)
    expect(visitCount).toBe(6)
    expect(nextVisit).toMatchObject({ id: 'appointment-mira-tomorrow', therapistId: DEMO_THERAPIST_IDS.sora })
    const latest = state.observations.filter((item) => item.clientId === mira).map((item) => item.observedAt).sort().at(-1) ?? ''
    expect((lastRecordedAt ?? '') >= latest).toBe(true)
  })

  it('hands the charts the very scores its trend was read from', () => {
    for (const { id } of state.clients) {
      const { trend, series } = summary(id)
      expect(series.length).toBe(trend?.count ?? 0)
      expect(series[0]?.value).toBe(trend?.first.value)
      expect(series.at(-1)?.value).toBe(trend?.latest.value)
    }
  })

  it('compares the last visit with what was recorded after it, and with nothing else', () => {
    // The reason to look at Lena first is that same comparison, so the two can never disagree.
    const { attention, sinceVisit } = summary(lena)
    expect(attention).toMatchObject({ kind: 'higher_since_visit', from: sinceVisit?.first.value, to: sinceVisit?.latest.value })
    expect(sinceVisit?.polarity).toBe('worse')
    expect(summary(jonas)).toMatchObject({ lastVisit: null, sinceVisit: null, series: [] })
    const quiet = { ...state, observations: state.observations.filter((item) => item.clientId !== lena || item.source === 'arrival') }
    expect(summary(lena, quiet)).toMatchObject({ sinceVisit: null })
    expect(summary(lena, quiet).lastVisit).not.toBeNull()
  })

  it('counts as lower or higher only what the line beside each client says is 2 or more points', () => {
    for (const { id } of state.therapists) {
      const { clients, counts } = practiceOverview(state, id, now)
      const lines = clients.flatMap(({ trend }) => (trend && trend.count > 1 ? [changeAmount(trend)] : []))
      const said = (direction: string) => lines.filter((line) => Number(/^(\d+) points? /.exec(line)?.[1] ?? 0) >= 2 && line.endsWith(direction)).length
      expect([counts.better, counts.higher]).toEqual([said('lower'), said('higher')])
      expect(practiceWords(counts)).toMatchObject({ compared: lines.length, better: expect.stringContaining('2 or more points lower') })
    }
  })

  it('returns null for someone unknown, and leaves everything recorded out while health details are private', () => {
    expect(clientSummary(state, 'nobody', now)).toBeNull()
    const hidden = { ...state, clients: state.clients.map((client) => (client.id === lena ? { ...client, consents: { ...client.consents, healthData: false } } : client)) }
    expect(summary(lena, hidden)).toMatchObject({ healthShared: false, area: null, areaLabel: null, trend: null, series: [], sinceVisit: null, lastRecordedAt: null, attention: null })
    expect(summary(lena, hidden).nextVisit).not.toBeNull()
  })

  it('never carries the words of a note, private or not', () => {
    const everything = JSON.stringify(state.clients.map((client) => summary(client.id)))
    expect(state.notes.some((note) => note.visibility === 'private')).toBe(true)
    for (const { body } of state.notes) expect(everything).not.toContain(body)
    for (const { note } of state.observations) if (note) expect(everything).not.toContain(note)
  })

  it('names one side when only one side was recorded', () => {
    const observations = state.observations.map((item) => ({ ...item, entries: item.entries.filter((entry) => entry.side === 'left') }))
    expect(summary(amina, { ...state, observations })).toMatchObject({ area: 'foot:left', areaLabel: 'Left ankle and foot' })
  })
})

describe('areaStory', () => {
  it('names both sides only when every score was alike, and the same way for the client and the therapist', () => {
    const named = (left: number[], right: number[]) => {
      const observations = left.map((pain, index): CareObservation => {
        const at = new Date(now - (left.length - index) * 86_400_000).toISOString()
        return {
          id: `${index}`, clientId: jonas, source: 'home', observedAt: at, recordedAt: at, recordedBy: { role: 'client', id: jonas },
          entries: [{ region: 'shoulder', side: 'left', pain }, { region: 'shoulder', side: 'right', pain: right[index] ?? 0 }],
        }
      })
      const from = { ...state, observations }
      expect(summary(jonas, from).areaLabel).toBe(areaStory(from, jonas, now)?.label)
      return areaStory(from, jonas, now)
    }
    expect(named([7, 5, 4, 2], [7, 5, 4, 2])).toMatchObject({ label: 'Shoulders', areas: ['shoulder:left', 'shoulder:right'] })
    // Alike at both ends, in number, lowest and highest, but not on the days between.
    expect(named([7, 5, 4, 2], [7, 4, 5, 2])).toMatchObject({ label: 'Left shoulder', areas: ['shoulder:left'] })
  })
})

describe('mainArea', () => {
  it('leads with the higher score when two areas share the newest entry', () => {
    const at = (day: number) => new Date(now - day * 86_400_000).toISOString()
    const entry = (id: string, day: number, entries: Array<[AreaKey, number]>): CareObservation => ({
      id, clientId: jonas, source: 'home', observedAt: at(day), recordedAt: at(day), recordedBy: { role: 'client', id: jonas },
      entries: entries.map(([area, pain]) => ({ ...parseAreaKey(area)!, pain })),
    })
    const lead = (...observations: CareObservation[]) => mainArea({ ...state, observations }, jonas, now)
    expect(lead(entry('a', 9, [['shoulder_blade:left', 3], ['shoulder_blade:right', 2]]), entry('b', 1, [['shoulder_blade:left', 3], ['shoulder_blade:right', 4]]))).toBe('shoulder_blade:right')
    // Recorded less often, but higher in the entry both share.
    expect(lead(entry('a', 9, [['knee:left', 3]]), entry('b', 5, [['knee:left', 3], ['hip:left', 2]]), entry('c', 1, [['knee:left', 3], ['hip:left', 4]]))).toBe('hip:left')
    // Scored alike, the area recorded more often keeps the lead.
    expect(lead(entry('a', 9, [['knee:left', 3]]), entry('b', 1, [['hip:left', 3], ['knee:left', 3]]))).toBe('knee:left')
    expect(mainArea(state, jonas, now)).toBeNull()
  })
})

describe('practiceOverview', () => {
  it('puts reasons first in their fixed order, then whoever comes next, and counts by direction', () => {
    const { clients, counts } = practiceOverview(state, DEMO_THERAPIST_IDS.amara, now)
    const hers = state.therapists.find((item) => item.id === DEMO_THERAPIST_IDS.amara)?.assignedClientIds ?? []
    expect(clients.map((item) => item.client.id).sort()).toEqual([...hers].sort())
    const withReason = clients.filter((item) => item.attention)
    expect(clients.slice(0, withReason.length)).toEqual(withReason)
    expect(withReason.map((item) => item.attention?.kind)).toEqual(['higher_since_visit', 'worse_next_day', 'high_at_each_visit'])
    // Then the day's order: Noa comes first today.
    expect(clients[withReason.length]?.client.id).toBe(noa)
    expect(counts.better + counts.same + counts.higher + counts.noComparison).toBe(clients.length)
    // Jonas has nothing to compare yet.
    expect(counts.noComparison).toBe(1)
  })

  it('shows a therapist only assigned clients', () => {
    const ids = practiceOverview(state, DEMO_THERAPIST_IDS.sora, now).clients.map((item) => item.client.id)
    expect(ids).not.toContain(noa)
    expect(practiceOverview(state, 'nobody', now)).toEqual({ clients: [], counts: { better: 0, same: 0, higher: 0, noComparison: 0 } })
  })
})
