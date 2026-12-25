import { useId, useState } from 'react'
import { Modal } from '@/components/design-system/Modal'
import type { ConsentState, DemoClient } from '@/data/demo/model'
import { useDemoStore } from '@/data/demo/store'
import { ConfirmItsYou } from './ConfirmItsYou'
import { useConsentGuard } from './freshAuth'
import './consent.css'

type ConsentKey = keyof ConsentState

/** What each choice allows, in the words a client would use. */
const CONSENT_CHOICES: ReadonlyArray<{ key: ConsentKey; title: string; allows: string }> = [
  {
    key: 'healthData',
    title: 'Health details',
    allows: 'Lets your therapists see your pain scores, your own words and your measurements. Turned off, only you can. Working notes they wrote themselves stay with them.',
  },
  {
    key: 'reminders',
    title: 'Reminders',
    allows: 'About your visits, and how you feel the day after one. This demo never sends messages.',
  },
  {
    key: 'photography',
    title: 'Progress photos',
    allows: 'You and your therapist can take posture photos. Turned off, the camera stays closed and saved photos are hidden.',
  },
  {
    key: 'handoff',
    title: 'Reports for your doctor',
    allows: 'Your therapist can prepare a summary for a doctor or other professional. You still agree to each one before it is shared. Turned off, they can neither prepare nor open one.',
  },
  {
    key: 'aiProcessing',
    title: 'AI writing help',
    allows: 'AI can help word written summaries. It never decides what your records show. That stays with your therapist.',
  },
]

export function ConsentSection({ client }: { client: DemoClient }) {
  const updateConsent = useDemoStore((state) => state.updateConsent)
  const evaluate = useConsentGuard(client)
  const [pending, setPending] = useState<{ key: ConsentKey; value: boolean } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const baseId = useId()

  const apply = (key: ConsentKey, value: boolean) => {
    updateConsent(client.id, key, value)
    const title = CONSENT_CHOICES.find((choice) => choice.key === key)?.title ?? 'Choice'
    setAnnouncement(`${title} turned ${value ? 'on' : 'off'}.`)
  }

  const request = (key: ConsentKey, value: boolean) => {
    const guard = evaluate('change_consent')
    if (guard.allowed) apply(key, value)
    else if (guard.reason === 'fresh_authentication_required') setPending({ key, value })
    else setAnnouncement('Only you can change your consent choices.')
  }

  return (
    <>
      <ul className="consent-list">
        {CONSENT_CHOICES.map(({ key, title, allows }) => {
          const on = client.consents[key]
          const titleId = `${baseId}-${key}-title`
          const allowsId = `${baseId}-${key}-allows`
          return (
            <li key={key} className="consent-row">
              <div className="consent-row__copy">
                <strong id={titleId}>{title}</strong>
                <p id={allowsId}>{allows}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-labelledby={titleId}
                aria-describedby={allowsId}
                className="consent-switch"
                onClick={() => request(key, !on)}
              >
                <span className="consent-switch__track" aria-hidden="true">
                  <span className="consent-switch__thumb" />
                </span>
                <span className="consent-switch__state" aria-hidden="true">
                  {on ? 'On' : 'Off'}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </p>
      <Modal
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        title="Change a consent choice"
      >
        <ConfirmItsYou
          reason="Consent choices decide who can see and do what with your records."
          onConfirmed={() => {
            if (pending) apply(pending.key, pending.value)
            setPending(null)
          }}
        />
      </Modal>
    </>
  )
}
