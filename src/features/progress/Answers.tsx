import { useId, type ReactNode } from 'react'
import { CometTracks, GoalPath, LevelBars, MovementArc, ResponseStrip, type CometRow } from '@/components/charts'
import { Badge } from '@/components/design-system/Badge'
import { Card } from '@/components/design-system/Card'
import type { DemoStore } from '@/data/demo/store'
import {
  changeAmount,
  easeTrend,
  movementTrend,
  ROM_METHOD_LABEL,
  stiffnessTrend,
  type RomMethod,
  type StiffnessAssessment,
  type ThenNow,
} from '@/domain/care'
import { lowerFirst, nb, responseLabel, romTitle, type Audience, type DayAfter, type GoalSeries, type RomGroup } from './model'
import { dayAfterAnswer, headline, longDate, movementHeadline, standing, tracksHeadline, type SideGroup } from './story'

export type SubHeading = 'h2' | 'h3'

/** A headline that breaks where it is said to pause, after its subject: "Right shoulder blade, | up from 4 to 6". */
export function Headline({ text }: { text: string }) {
  const pause = text.indexOf(', ') + 1
  if (pause === 0) return text
  return (
    <>
      <span className="headline__part">{text.slice(0, pause)}</span> <span className="headline__part">{text.slice(pause + 1)}</span>
    </>
  )
}

export function AnswerCard({ Heading, title, detail, wide, className, children }: { Heading: SubHeading; title: string; detail?: ReactNode; wide?: boolean; className?: string; children?: ReactNode }) {
  const id = useId()
  return (
    <Card as="section" className={`answer ${wide ? 'answer--wide' : ''} ${className ?? ''}`} aria-labelledby={id}>
      <header className="answer__head">
        <Heading id={id}>
          <Headline text={title} />
        </Heading>
        {detail ? <p>{detail}</p> : null}
      </header>
      {children}
    </Card>
  )
}

// ---------- Then and now ----------

const dates = (trend: ThenNow) => (trend.count === 1 ? undefined : `First on ${longDate(trend.first.at)}, latest on ${longDate(trend.latest.at)}`)

function row(id: string, label: string, trend: ThenNow): CometRow {
  const lowerIsBetter = trend.measure === 'pain' || trend.measure === 'stiffness'
  const point = (item: ThenNow['first']) => {
    const share = trend.measure === 'movement' ? item.value / 100 : item.value / 10
    return { place: lowerIsBetter ? 1 - share : share, text: item.degrees === undefined ? `${item.value}` : `${item.degrees}°` }
  }
  return { id, label, latest: point(trend.latest), first: trend.count > 1 ? point(trend.first) : undefined, change: changeAmount(trend), detail: dates(trend), polarity: trend.polarity, tone: trend.measure === 'pain' ? 'pain' : 'measure' }
}

export type Track = { readonly id: string; readonly label: string; readonly trend: ThenNow }

export function ThenAndNow({ tracks, since, ...card }: { tracks: readonly Track[]; since: number; Heading: SubHeading; wide: boolean }) {
  return (
    <AnswerCard {...card} className="answer--tracks" title={tracksHeadline(tracks.map(({ trend }) => trend))} detail={`Then and now, since ${longDate(since)}`}>
      <CometTracks label="Then and now, right is better" rows={tracks.map(({ id, label, trend }) => row(id, label, trend))} />
    </AnswerCard>
  )
}

// ---------- The day after ----------

export function DayAfterAnswer({ rows, therapists, ...card }: { rows: readonly DayAfter[]; therapists: DemoStore['therapists']; Heading: SubHeading; wide: boolean }) {
  const answer = dayAfterAnswer(rows)
  if (!answer) return null
  return (
    <AnswerCard {...card} title={answer.headline} className="split">
      <ResponseStrip
        label="How the day after each visit felt"
        summary={answer.detail}
        visits={rows.map(({ visit, response }) => ({
          id: visit.id,
          at: visit.at,
          value: response?.response ?? null,
          word: response ? responseLabel(response.response) : 'No reply',
          who: visit.therapistName,
          portrait: therapists.find((item) => item.id === visit.therapistId)?.portrait,
        }))}
      />
    </AnswerCard>
  )
}

// ---------- Goals ----------

export function GoalsAnswer({ series, audience, name, Heading, wide }: { series: readonly GoalSeries[]; audience: Audience; name: string; Heading: SubHeading; wide: boolean }) {
  return (
    <Card as="section" className={`answer answer--goals ${wide ? 'answer--wide' : ''}`} aria-label={audience === 'client' ? 'Your goals' : `${name}’s goals`}>
      {series.map(({ goal, scores }) => {
        const trend = easeTrend(scores)
        const said = !trend ? 'Not rated in this period' : trend.count === 1 ? `Rated once, ${lowerFirst(standing(trend))}` : `${standing(trend)}, where ${nb('10 is easy')}`
        return (
          <article key={goal.id} className="split goal">
            <header className="answer__head">
              <Heading>“{goal.wording}”</Heading>
              {goal.status === 'active' ? null : <Badge tone="favourable">{goal.status === 'achieved' ? 'Achieved' : 'Paused'}</Badge>}
            </header>
            {trend ? (
              <GoalPath label={`Ease of: ${goal.wording}`} summary={said} points={scores.map((score) => ({ id: score.id, at: score.at, value: score.score }))} />
            ) : (
              <p className="answer__quiet">{said}</p>
            )}
          </article>
        )
      })}
    </Card>
  )
}

// ---------- Movement ----------

const METHOD: Record<Audience, Record<RomMethod, string>> = {
  client: { goniometer: 'measured with a goniometer', visual_estimate: 'estimated by eye' },
  therapist: { goniometer: ROM_METHOD_LABEL.goniometer.toLocaleLowerCase(), visual_estimate: ROM_METHOD_LABEL.visual_estimate.toLocaleLowerCase() },
}

export function MovementAnswer({ groups, audience, Heading, wide }: { groups: readonly RomGroup[]; audience: Audience; Heading: SubHeading; wide: boolean }) {
  const movements = groups.flatMap((group) => {
    const trend = movementTrend(group.points)
    return trend ? [{ group, title: romTitle(group, audience), trend }] : []
  })
  const Sub = Heading === 'h2' ? 'h3' : 'h4'
  const method = (value: RomMethod) => METHOD[audience][value]
  const methods = new Set(movements.map(({ group }) => group.method))
  const shared = movements.length > 1 && methods.size === 1 ? method([...methods][0] as RomMethod) : null
  return (
    <AnswerCard
      Heading={Heading}
      wide={wide}
      title={movementHeadline(movements)}
      detail={shared ? `${shared.charAt(0).toLocaleUpperCase()}${shared.slice(1)}` : undefined}
      className="answer--movement"
    >
      <div className="movements" data-count={Math.min(3, movements.length)} data-shared={shared ? '' : undefined}>
        {movements.map(({ group, title, trend }) => (
          <section key={group.key} aria-label={title}>
            {movements.length > 1 ? <Sub>{title}</Sub> : null}
            <MovementArc
              movement={group.measured.movement}
              side={group.measured.side}
              label={title}
              first={trend.count > 1 ? trend.first.degrees : undefined}
              latest={trend.latest.degrees ?? 0}
              typical={group.typicalDegrees}
              caption={shared ? changeAmount(trend) : `${changeAmount(trend)}, ${method(group.method)}`}
            />
          </section>
        ))}
      </div>
    </AnswerCard>
  )
}

// ---------- Stiffness ----------

export function StiffnessAnswer({
  group,
  items,
  audience,
  therapistName,
  ...card
}: {
  group: SideGroup
  items: readonly StiffnessAssessment[]
  audience: Audience
  therapistName: (id: string) => string
  Heading: SubHeading
  wide: boolean
}) {
  const trend = stiffnessTrend(items)
  if (!trend) return null
  return (
    <AnswerCard {...card} title={headline(`${group.label} stiffness`, trend)} className="split">
      <LevelBars
        label={`Stiffness by touch, ${lowerFirst(group.label)}`}
        summary={audience === 'client' ? 'Felt by touch, 10 is very stiff' : 'By palpation, 10 is very stiff'}
        points={items.map((item) => ({ id: item.id, at: Date.parse(item.recordedAt), value: item.stiffness, who: therapistName(item.therapistId) }))}
        ends={['Supple', 'Very stiff']}
      />
    </AnswerCard>
  )
}
