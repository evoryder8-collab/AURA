import { ClipboardCheck, Timer } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { DemoAppointment } from '@/data/demo/model'

/** The one step that comes next for a visit: arrival first, then the table. */
export function VisitAction({ appointment }: { appointment: DemoAppointment }) {
  if (!appointment.arrival) {
    return (
      <Link className="button button--primary button--lg" to={`/therapist/arrival/${appointment.id}`}>
        <ClipboardCheck size={20} aria-hidden="true" /> Begin arrival
      </Link>
    )
  }
  const started = appointment.session && !appointment.session.finishedAt
  return (
    <Link className="button button--primary button--lg" to={`/therapist/session/${appointment.id}`}>
      <Timer size={20} aria-hidden="true" /> {started ? 'Return to Session Mode' : 'Open Session Mode'}
    </Link>
  )
}
