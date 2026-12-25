import { useCallback, useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '@/components/design-system/Card'
import { Spinner } from '@/components/design-system/Spinner'
import { Segmented } from '@/components/ui/Segmented'
import { clientObservations, clientRecovery, clientSummary, getClient, getTherapist, mainArea } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import type { DemoClient } from '@/data/demo/model'
import { easeTrend, movementTrend, painTrend, recordedAreas, stiffnessTrend, type AreaKey } from '@/domain/care'
import { fmtDate, unbroken } from '@/lib/formatting/time'
import { healthDataShared } from '@/lib/security/demoConsent'
import { DayAfterAnswer, GoalsAnswer, MovementAnswer, StiffnessAnswer, ThenAndNow, type SubHeading, type Track } from './Answers'
import { Entries, Table } from './Entries'
import { Figure, JourneyHero, type Story } from './JourneyHero'
import {
  completedVisits,
  dayAfterSeries,
  emptyAnswer,
  goalSeries,
  inWindow,
  outOf10,
  painSeries,
  percentOfTypical,
  rangePhrase,
  rangeWindow,
  romGroups,
  romTitle,
  round1,
  type Audience,
  type PainPoint,
  type TimeWindow,
} from './model'
import { OverallPattern } from './OverallPattern'
import { arrange, entrySource, groupSides, painAnswer, RANGE_LABEL, rangeChoices, stiffnessFor, type AnswerKey } from './story'
import './progress.css'

/** One person's record as a story: for the client on their own page, for their therapist on the profile. */
export function ProgressExplorer({ clientId, audience }: { clientId: string; audience: Audience }) {
  const hydrated = useDemoStore((state) => state.hydrated)
  const client = useDemoStore((state) => getClient(state, clientId))
  if (!hydrated) return <Spinner label="Opening progress" />
  if (!client) return null
  // A client always sees their own record; a therapist only while it is shared with them.
  if (audience === 'therapist' && !healthDataShared(client)) return <Private name={client.preferredName} />
  return <Explorer client={client} audience={audience} />
}

function Explorer({ client, audience }: { client: DemoClient; audience: Audience }) {
  const state = useDemoStore()
  const [now] = useState(() => Date.now())
  const [chosen, setChosen] = useState<AreaKey | null>(null)
  const [picked, setPicked] = useState<keyof typeof RANGE_LABEL | null>(null)
  const headingId = useId()
  const name = client.preferredName
  const Heading = audience === 'client' ? 'h1' : 'h2'
  const Sub: SubHeading = audience === 'client' ? 'h2' : 'h3'
  const therapistName = useCallback((id: string) => getTherapist(state, id)?.preferredName ?? 'Therapist', [state])
  const recorder = useCallback(
    ({ recordedBy: by }: PainPoint) => (!by ? null : by.role === 'therapist' ? therapistName(by.id) : by.id !== client.id ? null : audience === 'client' ? 'You' : name),
    [therapistName, client.id, audience, name],
  )
  const describe = useCallback((point: PainPoint) => entrySource(point, audience, recorder(point)), [audience, recorder])

  const record = useMemo(() => {
    const own = <T extends { readonly clientId: string }>(items: readonly T[]) => items.filter((item) => item.clientId === client.id)
    const visits = completedVisits(state.appointments, state.therapists, client.id)
    const observations = clientObservations(state, client.id)
    const confirmations = own(state.confirmations)
    const series = (area: AreaKey, window: TimeWindow) => painSeries(observations, confirmations, area, window, visits)
    /** Everything recorded so far, whatever the range. */
    const whole = (area: AreaKey) => series(area, { from: 0, to: now, startsAtFirstEntry: false })
    const lead = mainArea(state, client.id, now)
    const areas = recordedAreas(observations)
    const groups = groupSides(lead ? [lead, ...areas.filter((area) => area !== lead)] : areas, (area) => whole(area).map((point) => `${point.at}=${point.pain}`).join())
    const times = [...observations.map((item) => Date.parse(item.observedAt)), ...visits.map((visit) => visit.at)]
    return { own, visits, series, whole, groups, firstAt: times.length > 0 ? Math.min(...times) : undefined }
  }, [state, client.id, now])

  const { visits, firstAt } = record
  const ranges = rangeChoices(firstAt, now)
  // Opens on the days that Home, Today and the client list summarise, so all of them tell one story.
  const range = picked ?? (ranges.includes('days90') ? 'days90' : 'all')
  const window = useMemo(() => rangeWindow(range, visits, firstAt, now), [range, visits, firstAt, now])
  const stories = useMemo<Story[]>(
    () =>
      record.groups.flatMap((group) => {
        const latest = record.whole(group.key).at(-1)
        return latest ? [{ ...group, points: record.series(group.key, window), latest }] : []
      }),
    [record, window],
  )
  const faces = useMemo(
    () => visits.map((visit) => ({ id: visit.id, at: visit.at, name: visit.therapistName, portrait: getTherapist(state, visit.therapistId)?.portrait })),
    [visits, state],
  )

  const story = stories.find(({ key }) => key === chosen) ?? stories[0]
  if (!story) return <NothingYet client={client} audience={audience} Heading={Heading} />

  const within = <T extends { readonly recordedAt: string }>(items: readonly T[]) => items.filter((item) => inWindow(Date.parse(item.recordedAt), window))
  const stiffnessItems = within(record.own(state.stiffness))
  const stiffness = stiffnessFor(stiffnessItems, story.areas)
  const movements = romGroups(record.own(state.rom), window)
  const goals = goalSeries(state.goals, state.goalScores, client.id, story.key, window)
  const responses = dayAfterSeries(record.own(state.followUps), visits, window)
  const answer = painAnswer(story.label, story.points) ?? {
    headline: `${story.label}, no entries ${rangePhrase(range, audience)}`,
    detail: emptyAnswer({ earlier: story.latest, visits, window, audience, clientName: name, now }),
  }

  const tracks: Track[] = []
  const track = (id: string, label: string, trend: Track['trend'] | null) => trend && tracks.push({ id, label, trend })
  track('pain', `${story.label} pain`, painTrend(story.points))
  if (stiffness) track('stiffness', `${stiffness.group.label === story.label ? 'Stiffness' : `${stiffness.group.label} stiffness`}`, stiffnessTrend(stiffness.items))
  for (const group of movements) track(group.key, romTitle(group, audience), movementTrend(group.points))
  for (const { goal, scores } of goals) track(goal.id, `“${goal.wording}”`, easeTrend(scores))

  const present = new Set<AnswerKey>()
  // One row would only repeat the headline above it.
  if (tracks.length > 1) present.add('tracks')
  if (responses.some(({ response }) => response)) present.add('response')
  if (goals.length > 0) present.add('goals')
  if (movements.length > 0) present.add('movement')
  if (stiffness) present.add('stiffness')

  const card = { Heading: Sub }
  const answers = {
    tracks: (wide: boolean) => <ThenAndNow {...card} wide={wide} tracks={tracks} since={Math.min(...tracks.map(({ trend }) => Date.parse(trend.first.at)))} />,
    response: (wide: boolean) => <DayAfterAnswer {...card} wide={wide} rows={responses} therapists={state.therapists} />,
    goals: (wide: boolean) => <GoalsAnswer {...card} wide={wide} series={goals} audience={audience} name={name} />,
    movement: (wide: boolean) => <MovementAnswer {...card} wide={wide} figure={client.figure} groups={movements} audience={audience} therapistName={therapistName} />,
    stiffness: (wide: boolean) => (stiffness ? <StiffnessAnswer {...card} {...stiffness} wide={wide} therapistName={therapistName} /> : null),
  }

  // Only the range's visits are classified, so the panel, its facts and its table read one series.
  const pattern = audience === 'therapist' ? clientRecovery(state, client.id, window).result : null

  return (
    <div className={`progress progress--${audience}`}>
      <JourneyHero
        Heading={Heading}
        headingId={headingId}
        answer={answer}
        stories={stories}
        story={story}
        onStory={setChosen}
        controls={ranges.length > 1 ? <Segmented label="Time range" value={range} options={ranges.map((value) => ({ value, label: RANGE_LABEL[value] }))} onChange={setPicked} /> : null}
        window={window}
        now={now}
        visits={faces}
        figure={client.figure}
        describe={describe}
      />
      <div className="progress__answers">
        {arrange(present, movements.length).map(({ key, wide }) => (
          <div key={key} className={wide ? 'progress__wide' : undefined}>
            {answers[key](wide)}
          </div>
        ))}
      </div>
      {pattern ? <OverallPattern result={pattern} newestEntryAt={Math.max(...stories.map(({ latest }) => latest.at))} summary={clientSummary(state, client.id, now)} Heading={Sub} /> : null}
      <Entries
        stories={stories}
        stiffness={groupSides([...new Set(stiffnessItems.map((item) => item.area))], (area) => stiffnessItems.filter((item) => item.area === area).map((item) => `${item.recordedAt}=${item.stiffness}`).join()).map((group) => ({
          group,
          items: stiffnessItems.filter((item) => item.area === group.key),
        }))}
        movements={movements}
        goals={goals}
        responses={responses}
        audience={audience}
        therapistName={therapistName}
        recorder={recorder}
      >
        {pattern && pattern.evidence.includedPoints.length > 0 ? (
          <Table
            caption="Recovery Index at each visit, prototype"
            head={['Visit', 'Index', 'Pain', 'Stiffness', 'Range of motion']}
            rows={pattern.evidence.includedPoints.map(({ observedAt, recoveryIndex, rawScores: { pain, stiffness: stiff, rom } }) => [
              unbroken(fmtDate(observedAt)),
              unbroken(`${round1(recoveryIndex)} of 100`),
              pain === null ? 'Not recorded' : outOf10(pain),
              stiff === null ? 'Not recorded' : outOf10(stiff),
              rom === null ? 'Not measured' : `${percentOfTypical(rom)} of typical`,
            ])}
          />
        ) : null}
      </Entries>
    </div>
  )
}

/** Before the first entry: the figure stands ready, and the one thing to do is said once. */
function NothingYet({ client, audience, Heading }: { client: DemoClient; audience: Audience; Heading: 'h1' | 'h2' }) {
  return (
    <div className="progress">
      <Card as="section" tone="hero" className="journey-hero journey-hero--quiet">
        <Figure figure={client.figure} />
        <div className="journey-hero__head">
          <Heading className="journey-hero__answer">Nothing recorded yet</Heading>
          <p className="journey-hero__detail">
            {audience === 'client'
              ? 'Mark where you feel it and how strong it is. Your body and your curve start here with the first entry.'
              : `The journey starts with the first score, from ${client.preferredName} at home or from you on arrival.`}
          </p>
          {audience === 'client' ? (
            <Link to="/client/log" className="button button--primary button--lg">
              Log how I feel
            </Link>
          ) : null}
        </div>
      </Card>
    </div>
  )
}

function Private({ name }: { name: string }) {
  return (
    <div className="progress">
      <Card as="section" className="progress-private">
        <h2>{name} keeps health details private</h2>
        <p>Scores, movement and goals appear here once {name} shares them again. Visits and bookings stay as they are.</p>
      </Card>
    </div>
  )
}
