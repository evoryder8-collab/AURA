import { Lock } from 'lucide-react'
import type { ReactNode } from 'react'
import { Ranges } from '@/components/ui/Ranges'
import type { DemoState } from '@/data/demo/model'
import { getTherapist, type ClientSummary } from '@/data/demo/selectors'
import { SESSION_RESPONSE_LABEL } from '@/domain/care'
import { serviceName } from '@/features/visits/slots'
import { fmtShortDate, minutesLabel, relativeDay, unbroken } from '@/lib/formatting/time'
import './facts.css'

type Props = { state: DemoState; therapistId: string }

const byWhom = ({ state, therapistId }: Props, id: string) => (id === therapistId ? 'you' : (getTherapist(state, id)?.preferredName ?? 'a colleague'))

export function Fact({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="fact">
      <h3>{title}</h3>
      {children}
    </div>
  )
}

/**
 * The last completed visit and how the client said they felt the next day: what was recorded, not what it means.
 * `quoted` holds the client's words that already stand beside it, so they are not said twice.
 */
export function LastVisitFact({ summary: { healthShared, lastVisit }, now, quoted = [], ...props }: Props & { summary: ClientSummary; now: number; quoted?: readonly string[] }) {
  if (!lastVisit) return null
  const reply = healthShared ? props.state.followUps.find((item) => item.appointmentId === lastVisit.id) : undefined
  return (
    <Fact title="Last visit">
      <p>
        {unbroken(relativeDay(lastVisit.startsAt, now))} with {byWhom(props, lastVisit.therapistId)}, {serviceName(lastVisit.sessionType).toLocaleLowerCase()},{' '}
        {unbroken(minutesLabel(lastVisit.session?.summary?.actualMinutes ?? lastVisit.durationMinutes))}.
        {reply ? ` Felt ${SESSION_RESPONSE_LABEL[`${reply.response}`].toLocaleLowerCase()} the next day${reply.note && !quoted.includes(reply.note) ? `: “${reply.note}”` : '.'}` : ''}
      </p>
    </Fact>
  )
}

/** The practice's latest working note, always marked as private. */
export function LastNoteFact({ clientId, ...props }: Props & { clientId: string }) {
  const note = props.state.notes.filter((item) => item.clientId === clientId && item.visibility === 'private').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  if (!note) return null
  return (
    <Fact title="Last note">
      <p>
        <Ranges text={note.body} />
      </p>
      <p className="fact__private">
        <Lock size={15} aria-hidden="true" /> Private, never shared. {unbroken(`By ${byWhom(props, note.therapistId)}`)}, {unbroken(fmtShortDate(note.createdAt))}.
      </p>
    </Fact>
  )
}
