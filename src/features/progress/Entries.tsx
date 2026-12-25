import type { ReactNode } from 'react'
import { useId } from 'react'
import { OBSERVATION_SOURCE_LABEL, ROM_METHOD_LABEL, type StiffnessAssessment } from '@/domain/care'
import { fmtDate, fmtTime, unbroken } from '@/lib/formatting/time'
import { GAP_DAYS, outOf10, responseLabel, romTitle, type Audience, type DayAfter, type GoalSeries, type PainPoint, type RomGroup } from './model'
import type { SideGroup } from './story'

const when = (at: number) => unbroken(`${fmtDate(at)}, ${fmtTime(at)}`)

/** Everything the charts draw, as tables, in one place. */
export function Entries({
  stories,
  stiffness,
  movements,
  goals,
  responses,
  audience,
  therapistName,
  recorder,
  children,
}: {
  stories: ReadonlyArray<SideGroup & { readonly points: readonly PainPoint[] }>
  stiffness: ReadonlyArray<{ readonly group: SideGroup; readonly items: readonly StiffnessAssessment[] }>
  movements: readonly RomGroup[]
  goals: readonly GoalSeries[]
  responses: readonly DayAfter[]
  audience: Audience
  therapistName: (id: string) => string
  recorder: (point: PainPoint) => string | null
  children?: ReactNode
}) {
  return (
    <details className="entries more">
      <summary>See every entry</summary>
      <p>
        Every number in the charts, as it was recorded. Where more than {unbroken(`${GAP_DAYS} days`)} passed without an entry, the curve is left open and says “No entries”. A score confirmed at arrival keeps its own date and
        is never counted twice.
      </p>
      {stories
        .filter(({ points }) => points.length > 0)
        .map(({ key, label, points }) => (
          <Table
            key={key}
            caption={`${label}, pain out of 10`}
            head={['When', 'Pain', 'How', 'Recorded by', 'Note', 'Confirmed at arrival']}
            rows={points.map((point) => [
              when(point.at),
              outOf10(point.pain),
              OBSERVATION_SOURCE_LABEL[point.source],
              `${recorder(point) ?? 'Not known'}${audience === 'therapist' && point.recordedAt !== point.observedAt ? `, entered ${when(Date.parse(point.recordedAt))}` : ''}`,
              point.note ?? 'None',
              point.confirmations.map((item) => unbroken(fmtDate(item.at))).join('; ') || 'No',
            ])}
          />
        ))}
      {responses.length > 0 ? (
        <Table
          caption="The day after each visit"
          head={['Visit', 'With', 'Next day']}
          rows={responses.map(({ visit, response }) => [unbroken(fmtDate(visit.at)), visit.therapistName, response ? responseLabel(response.response) : 'No reply'])}
        />
      ) : null}
      {goals
        .filter(({ scores }) => scores.length > 0)
        .map(({ goal, scores }) => (
          <Table
            key={goal.id}
            caption={`“${goal.wording}”, ease out of 10`}
            head={['When', 'Ease', 'How']}
            rows={scores.map((item) => [when(item.at), outOf10(item.score), OBSERVATION_SOURCE_LABEL[item.source]])}
          />
        ))}
      {movements.map((group) => (
        <Table
          key={group.key}
          caption={`${romTitle(group, audience)}, ${audience === 'client' ? (group.method === 'goniometer' ? 'measured' : 'estimated by eye') : ROM_METHOD_LABEL[group.method].toLocaleLowerCase()}`}
          head={['When', 'Degrees', 'Measured by']}
          rows={group.points.map((item) => [when(item.at), `${item.degrees}°`, therapistName(item.therapistId)])}
        />
      ))}
      {stiffness.map(({ group, items }) => (
        <Table
          key={group.key}
          caption={`${group.label}, stiffness out of 10, felt by touch`}
          head={['When', 'Stiffness', 'Recorded by']}
          rows={items.map((item) => [when(Date.parse(item.recordedAt)), outOf10(item.stiffness), therapistName(item.therapistId)])}
        />
      ))}
      {children}
    </details>
  )
}

export function Table({ caption, head, rows }: { caption: string; head: readonly string[]; rows: ReadonlyArray<readonly string[]> }) {
  const id = useId()
  return (
    // The region scrolls sideways on a phone, so it can be focused and scrolled with the keyboard.
    <div className="entries__table" role="region" aria-labelledby={id} tabIndex={0}>
      <table>
        <caption id={id}>
          <span>{caption}</span>
        </caption>
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, index) => (
            <tr key={index}>
              {cells.map((cell, column) => (column === 0 ? <th key={column} scope="row">{cell}</th> : <td key={column}>{cell}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
