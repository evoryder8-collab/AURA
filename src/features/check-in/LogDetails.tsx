import { ChevronDown } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Textarea } from '@/components/design-system/FormField'
import { Segmented } from '@/components/ui/Segmented'
import { NOTE_MAX, type Draft, type When } from './draft'
import { HeatScale } from './HeatScale'

const WHEN_LABEL: Record<When, string> = { now: 'Now', earlier: 'Earlier today', yesterday: 'Yesterday' }

/** Everything an entry can do without, out of the way until it is wanted. */
export function LogDetails({ draft, goal, onChange }: { draft: Draft; goal: string | null; onChange: (patch: Partial<Draft>) => void }) {
  const id = useId()
  // Reopened with something in it, it shows what it holds.
  const [open, setOpen] = useState(draft.note !== '' || draft.when !== 'now' || draft.ease !== null)
  const fields = useRef<HTMLDivElement>(null)
  const toggle = () => {
    flushSync(() => setOpen(!open))
    // On a phone they open below the edge of the screen.
    fields.current?.scrollIntoView?.({ block: 'nearest' })
  }
  return (
    <div className="log-more">
      <button type="button" className="log-quiet log-more__toggle" aria-expanded={open} aria-controls={id} onClick={toggle}>
        Add a note or time
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {open ? (
        <div ref={fields} id={id} className="log-more__fields">
          <div className="field">
            <span className="field__label">When did you notice it?</span>
            <Segmented
              label="When did you notice it?"
              value={draft.when}
              onChange={(when) => onChange({ when })}
              options={(Object.keys(WHEN_LABEL) as When[]).map((value) => ({ value, label: WHEN_LABEL[value] }))}
            />
          </div>
          <label className="field">
            <span className="field__label">Anything to add?</span>
            <Textarea
              value={draft.note}
              maxLength={NOTE_MAX}
              rows={2}
              placeholder="Turning to look behind the car still hurts."
              onChange={(event) => onChange({ note: event.target.value })}
            />
          </label>
          {goal ? (
            <div className="field">
              <span className="field__label">Your goal: {goal}. How easy is it today?</span>
              <HeatScale label={`${goal}, ease from 0 to 10`} value={draft.ease} onChange={(ease) => onChange({ ease })} tone="ease" />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
