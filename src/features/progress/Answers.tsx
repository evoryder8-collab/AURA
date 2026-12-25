import { useId, type ReactNode } from 'react'
import { CometTracks, GoalPath, LevelBars, MovementArc, ResponseStrip, type CometRow } from '@/components/charts'
import { Badge } from '@/components/design-system/Badge'
import { Card } from '@/components/design-system/Card'
import type { DemoStore } from '@/data/demo/store'
import {
  changeAmount,
  easeTrend,
  movementTrend,
  stiffnessTrend,
  type BodyFigure,
  type RomMethod,
  type StiffnessAssessment,
  type ThenNow,
} from '@/domain/care'
import { unbroken } from '@/lib/formatting/time'
import { lowerFirst, responseLabel, romTitle, type Audience, type DayAfter, type GoalSeries, type RomGroup } from './model'
import { capital, course, dayAfterAnswer, longDate, movementHeadline, standing, tracksHeadline, visitCount, type SideGroup } from './story'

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
        const { went, aside } = trend ? course(trend, scores.map((score) => score.score), 'rating') : { went: 'not rated in this period', aside: null }
        const more = trend?.count === 1 ? standing(trend) : aside
        const said = `${capital(went)}${more ? `, ${lowerFirst(more)}` : ''}`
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

/** "One dip on the way. Measured by Pratana.", or one of them without a full stop. */
const sentences = (...parts: ReadonlyArray<string | null>) => {
  const said = parts.flatMap((part) => (part ? [capital(part)] : []))
  return said.length > 1 ? `${said.join('. ')}.` : said[0]
}

/** Who measured it, and for the therapist with what. */
const METHOD: Record<Audience, Record<RomMethod, (who: string) => string>> = {
  client: { goniometer: (who) => `measured by ${who}`, visual_estimate: (who) => `estimated by eye by ${who}` },
  therapist: { goniometer: (who) => `goniometer, by ${who}`, visual_estimate: (who) => `visual estimate, by ${who}` },
}

export function MovementAnswer({
  figure,
  groups,
  audience,
  therapistName,
  Heading,
  wide,
}: {
  figure: BodyFigure
  groups: readonly RomGroup[]
  audience: Audience
  therapistName: (id: string) => string
  Heading: SubHeading
  wide: boolean
}) {
  const movements = groups.flatMap((group) => {
    const trend = movementTrend(group.points)
    const who = [...new Set(group.points.map((point) => therapistName(point.therapistId)))].join(' and ')
    return trend
      ? [{ group, title: romTitle(group, audience), trend, by: METHOD[audience][group.method](who), ...course(trend, group.points.map((point) => point.degrees), 'visit', visitCount(group.points)) }]
      : []
  })
  const Sub = Heading === 'h2' ? 'h3' : 'h4'
  const [only] = movements
  const alone = movements.length === 1
  const shared = !alone && new Set(movements.map(({ by }) => by)).size === 1
  return (
    <AnswerCard
      Heading={Heading}
      wide={wide}
      title={only && alone ? `${only.title}, ${only.went}` : movementHeadline(movements)}
      detail={only && shared ? capital(only.by) : undefined}
      className="answer--movement"
    >
      <div className="movements">
        {movements.map(({ group, title, trend, by, went, aside }) => (
          <section key={group.key} aria-label={title}>
            {movements.length > 1 ? <Sub>{title}</Sub> : null}
            <MovementArc
              figure={figure}
              movement={group.measured.movement}
              side={group.measured.side}
              label={title}
              first={trend.count > 1 ? trend.first.degrees : undefined}
              latest={trend.latest.degrees ?? 0}
              typical={group.typicalDegrees}
              caption={sentences(alone ? aside : went, shared ? null : by)}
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
  therapistName,
  ...card
}: {
  group: SideGroup
  items: readonly StiffnessAssessment[]
  therapistName: (id: string) => string
  Heading: SubHeading
  wide: boolean
}) {
  const trend = stiffnessTrend(items)
  if (!trend) return null
  const { went, aside } = course(trend, items.map((item) => item.stiffness), 'visit', visitCount(items))
  return (
    <AnswerCard {...card} title={`${group.label} stiffness, ${went}`} className="split">
      <LevelBars
        label={`Stiffness by touch, ${lowerFirst(group.label)}`}
        summary={sentences(aside, `${unbroken('10 is')} very stiff`)}
        points={items.map((item) => ({ id: item.id, at: Date.parse(item.recordedAt), value: item.stiffness, who: therapistName(item.therapistId) }))}
        ends={['Supple', 'Very stiff']}
      />
    </AnswerCard>
  )
}
