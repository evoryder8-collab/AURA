import { ClipboardCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '@/components/design-system/Card'
import { assetUrl } from '@/components/ui/assets'
import { Portrait } from '@/components/ui/Portrait'
import type { DemoAppointment, DemoTherapist } from '@/data/demo/model'
import { fmtTime, minutesLabel, relativeDay } from '@/lib/formatting/time'
import { serviceName } from './slots'
import './next-visit.css'

/** When, and with whom: the visit ahead, under the face of the therapist who will be there. */
export function NextVisitCard({
  visit,
  therapist,
  now,
  checkIn,
  children,
}: {
  visit: DemoAppointment
  therapist: DemoTherapist | undefined
  now: number
  /** The visit is today and the client has not said how they feel yet. */
  checkIn: boolean
  /** What else can be done about it. */
  children?: ReactNode
}) {
  const name = therapist?.preferredName ?? 'your therapist'
  return (
    <Card as="section" className="next-visit" aria-label="Your next visit">
      <div className="next-visit__copy">
        <h2 className="next-visit__when">
          <span className="nowrap">{relativeDay(visit.startsAt, now)}</span> <span className="nowrap">at {fmtTime(visit.startsAt)}</span>
        </h2>
        <p className="next-visit__with">
          <span className="nowrap">{minutesLabel(visit.durationMinutes)}</span> <span className="nowrap">with {name}</span>
        </p>
        <p className="next-visit__service">{serviceName(visit.sessionType)}</p>
        {checkIn || children ? (
          <div className="next-visit__actions">
            {checkIn ? (
              <Link className="button button--primary button--md" to={`/client/arrival/${visit.id}`}>
                <ClipboardCheck size={19} aria-hidden="true" /> Check in
              </Link>
            ) : null}
            {children}
          </div>
        ) : null}
      </div>
      {therapist?.portrait ? (
        <span className="next-visit__face" aria-hidden="true">
          <img src={assetUrl(therapist.portrait.hero)} alt="" decoding="async" />
        </span>
      ) : (
        <Portrait name={therapist?.displayName ?? ''} size="xl" className="next-visit__monogram" />
      )}
    </Card>
  )
}
