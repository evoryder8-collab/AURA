import { ClipboardCheck, Timer } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { DemoAppointment } from '@/data/demo/model'
import { isDue, isRunning } from './slots'

/**
 * The one step that comes next for a visit: arrival first, then the table. A running timer goes before both.
 * Before the day of the visit it stands back as a second choice.
 */
export function VisitAction({ appointment, now }: { appointment: DemoAppointment; now: number }) {
  const started = isRunning(appointment)
  const look = `button button--${isDue(appointment, now) ? 'primary' : 'secondary'} button--lg`
  if (!appointment.arrival && !started) {
    return (
      <Link className={look} to={`/therapist/arrival/${appointment.id}`}>
        <ClipboardCheck size={20} aria-hidden="true" /> Begin arrival
      </Link>
    )
  }
  return (
    <Link className={look} to={`/therapist/session/${appointment.id}`}>
      <Timer size={20} aria-hidden="true" /> {started ? 'Return to Session Mode' : 'Open Session Mode'}
    </Link>
  )
}
