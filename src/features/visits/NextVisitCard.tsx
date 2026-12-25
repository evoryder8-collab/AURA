import { clsx } from 'clsx'
import { Check, ClipboardCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '@/components/design-system/Card'
import type { DemoAppointment, DemoTherapist } from '@/data/demo/model'
import { fmtTime, minutesLabel, relativeDay } from '@/lib/formatting/time'
import { serviceName } from './slots'
import { TherapistFace } from './TherapistFace'
import './next-visit.css'

/** When, and with whom: a visit ahead, under the face of the therapist who will be there. */
export function NextVisitCard({
  visit,
  therapist,
  now,
  checkIn,
  full = false,
  label = 'Your next visit',
  children,
}: {
  /** Before it is booked, a visit has no id. */
  visit: Omit<DemoAppointment, 'id'> & { id?: string }
  therapist: DemoTherapist | undefined
  now: number
  /** The visit is today and the client has not said how they feel yet. */
  checkIn: boolean
  /** On the pages about visits: the therapist's whole name, when it ends and the room. */
  full?: boolean
  label?: string
  /** What else can be done about it. */
  children?: ReactNode
}) {
  const name = (full ? therapist?.displayName : therapist?.preferredName) ?? 'your therapist'
  return (
    <Card as="section" className={clsx('next-visit', full && 'next-visit--full')} aria-label={label}>
      <div className="next-visit__copy">
        <h2 className="next-visit__when">
          <span className="nowrap">{relativeDay(visit.startsAt, now)}</span> <span className="nowrap">at {fmtTime(visit.startsAt)}</span>
        </h2>
        <p className="next-visit__with">
          <span className="nowrap">{minutesLabel(visit.durationMinutes)} with</span> <span className="nowrap">{name}</span>
        </p>
        <p className="next-visit__service">
          {serviceName(visit.sessionType)}
          {full ? (
            <>
              , <span className="nowrap">until {fmtTime(Date.parse(visit.startsAt) + visit.durationMinutes * 60_000)}</span>
            </>
          ) : null}
        </p>
        {full ? <p className="next-visit__service">{visit.room}</p> : null}
        {checkIn || visit.arrival || children ? (
          <div className="next-visit__actions">
            {checkIn ? (
              <Link className="button button--primary button--md" to={`/client/arrival/${visit.id}`}>
                <ClipboardCheck size={19} aria-hidden="true" /> Check in
              </Link>
            ) : null}
            {visit.arrival ? (
              <p className="next-visit__here">
                <Check size={18} strokeWidth={2.6} aria-hidden="true" /> You’re checked in
              </p>
            ) : null}
            {children}
          </div>
        ) : null}
      </div>
      <TherapistFace therapist={therapist} />
    </Card>
  )
}
