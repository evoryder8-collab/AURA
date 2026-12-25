import { AnimatedNumber } from '@/components/charts'
import { Card } from '@/components/design-system/Card'
import { Portrait } from '@/components/ui/Portrait'
import type { DemoTherapist } from '@/data/demo/model'
import type { BonusSummary } from '@/domain/care'
import { bonusSentence, latestBonusCredit } from './bonusSentence'

/** The minutes therapists gave beyond the booked time. A quiet thank-you, not a balance. */
export function ExtraCare({ bonus, therapists, now }: { bonus: BonusSummary; therapists: readonly DemoTherapist[]; now: number }) {
  const latest = latestBonusCredit(bonus)
  const giver = therapists.find((item) => item.id === latest?.therapistId)
  if (!latest || !giver) return null
  return (
    <Card as="section" tone="gold" className="extra-care" aria-labelledby="extra-care-title">
      {/* With one giver the sentence below already says the total. */}
      <h2 id="extra-care-title" className="extra-care__total">
        {bonus.byTherapist.length > 1 ? (
          <>
            <span className="gradient-text">
              <AnimatedNumber value={bonus.lifetimeMinutes} duration={1200} />
            </span>{' '}
          </>
        ) : null}
        <span className="extra-care__unit">{bonus.byTherapist.length > 1 ? 'free extra minutes' : 'Free extra care'}</span>
      </h2>
      <span className="extra-care__faces" aria-hidden="true">
        {bonus.byTherapist.map(({ therapistId }) => {
          const person = therapists.find((item) => item.id === therapistId)
          return person ? <Portrait key={therapistId} name={person.displayName} portrait={person.portrait} size="sm" /> : null
        })}
      </span>
      <p className="extra-care__line">{bonusSentence(latest, bonus, giver, now)}</p>
    </Card>
  )
}
