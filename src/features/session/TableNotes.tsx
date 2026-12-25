import { memo } from 'react'
import { PainChip } from '@/components/ui/PainChip'
import type { DemoAppointment, DemoState } from '@/data/demo/model'
import { arrivalWords, clientSummary } from '@/data/demo/selectors'
import { areaLabel, type SessionPainPoint } from '@/domain/care'
import { Fact, LastNoteFact, LastVisitFact } from '@/features/clients/Facts'
import { unbroken, whenPhrase } from '@/lib/formatting/time'

/** What a therapist wants within reach at the table: today's points in the client's words, the last note, and how last time went. */
export const TableNotes = memo(function TableNotes({ appointment, points, state, now }: { appointment: DemoAppointment; points: readonly SessionPainPoint[]; state: DemoState; now: number }) {
  const summary = clientSummary(state, appointment.clientId, now)
  if (!summary) return null
  const strongest = [...points].sort((a, b) => b.pain - a.pain)
  // What they wrote for today leads. One entry can cover several areas; its words are quoted once.
  const quotes = [...new Map([arrivalWords(appointment), ...strongest].flatMap((entry) => (entry?.note ? [[entry.note, entry.observedAt] as const] : [])))]
  return (
    // Scrolls on its own beside the body, so the keyboard needs a way in.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <section className="session__notes" aria-label="At the table" tabIndex={0}>
      {strongest.length ? (
        // Shown only when neither the body nor the list under it can carry the names (session.css).
        <div className="session__named">
          <Fact title="Where it hurts">
            <ul className="session__areas">
              {strongest.map((point) => (
                <li key={point.area}>
                  <PainChip score={point.pain} /> {areaLabel(point.region, point.side)} <small>{whenPhrase(point.observedAt, now)}</small>
                </li>
              ))}
            </ul>
          </Fact>
        </div>
      ) : null}
      {quotes.length ? (
        <Fact title={`In ${summary.client.preferredName}’s words`}>
          {quotes.map(([note, at]) => (
            <p key={note} className="session__quote">
              “{note}” <span>{unbroken(whenPhrase(at, now))}</span>
            </p>
          ))}
        </Fact>
      ) : null}
      <LastNoteFact clientId={appointment.clientId} state={state} therapistId={appointment.therapistId} />
      <LastVisitFact summary={summary} state={state} therapistId={appointment.therapistId} now={now} quoted={quotes.map(([note]) => note)} />
    </section>
  )
})
