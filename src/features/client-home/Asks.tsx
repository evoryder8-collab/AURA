import { Link } from 'react-router-dom'
import { Card } from '@/components/design-system/Card'
import type { DoctorReport } from '@/domain/care'
import type { DemoAppointment } from '@/data/demo/model'
import { FeelingFace } from '@/features/follow-up/FeelingFace'
import { RESPONSES, responseLabel } from '@/features/follow-up/responses'
import { recipientInSentence } from '@/features/reports/model'

/** The day after a visit: the first tap is already the answer. */
export function FollowUpAsk({ visit, therapist }: { visit: DemoAppointment; therapist: string }) {
  return (
    <Card as="section" className="ask" aria-labelledby="ask-title">
      <h2 id="ask-title" className="title-md">
        How do you feel after your visit with {therapist}?
      </h2>
      <ul className="ask__faces">
        {RESPONSES.map((response) => (
          <li key={response}>
            <Link to={`/client/follow-up/${visit.id}`} state={{ response }}>
              <FeelingFace response={response} size={48} />
              <span>{responseLabel(response)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function ReportAsk({ report, therapist }: { report: DoctorReport; therapist: string }) {
  return (
    <Card as="section" className="ask" aria-labelledby="ask-title">
      <h2 id="ask-title" className="title-md">
        {therapist} prepared a summary for {recipientInSentence(report.recipient, 'your')}
      </h2>
      <p className="ask__line">Nothing is shared until you agree.</p>
      <Link className="button button--primary button--md" to={`/client/reports/${report.id}`}>
        Read it first
      </Link>
    </Card>
  )
}
