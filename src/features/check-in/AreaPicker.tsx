import { List } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { Modal } from '@/components/design-system/Modal'
import { painRamp } from '@/components/ui/pain'
import { areaKey, BODY_REGIONS, type AreaKey } from '@/domain/care'
import { dayPhrase } from '@/lib/formatting/time'
import type { Place } from './entry'

const GROUPS: ReadonlyArray<readonly [(typeof BODY_REGIONS)[number]['group'], string]> = [
  ['head_neck', 'Head and neck'],
  ['upper_body', 'Shoulders and front'],
  ['back', 'Back'],
  ['arms', 'Arms and hands'],
  ['hips_legs', 'Hips and legs'],
]

/** Every way to a place besides the figure itself: the ones recorded lately, and the whole list. */
export function AreaPicker({ recent, chosen, onChoose }: { recent: readonly Place[]; chosen: ReadonlySet<AreaKey>; onChoose: (areas: readonly AreaKey[]) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="log-pick">
      <p className="log-pick__hint">{recent.length ? 'Tap the spot, or pick a recent one' : 'Tap the spot on your body'}</p>
      {recent.length ? (
        <section className="log-pick__recent" aria-label="Recently recorded">
          {recent.map(({ areas, label, pain, observedAt }) => (
            <button key={areas[0]} type="button" aria-pressed={areas.every((area) => chosen.has(area))} onClick={() => onChoose(areas)}>
              {label}
              <b className="num" style={{ '--pain': painRamp(pain) } as CSSProperties}>
                {pain}
              </b>
              <span className="visually-hidden">out of 10 {dayPhrase(observedAt)}</span>
            </button>
          ))}
        </section>
      ) : (
        <p className="log-pick__fine">Nothing hurts today? Choose a place you are watching and set it to zero. Every entry helps.</p>
      )}
      <button type="button" className="log-quiet" onClick={() => setOpen(true)}>
        <List size={18} aria-hidden="true" /> Choose from a list
      </button>
      <Modal open={open} onOpenChange={setOpen} title="Where do you feel it?">
        <div className="log-list">
          {GROUPS.map(([group, label]) => (
            <fieldset key={group}>
              <legend>{label}</legend>
              {BODY_REGIONS.filter((region) => region.group === group).map((region) => (
                <button
                  key={region.id}
                  type="button"
                  aria-pressed={region.sides.some((side) => chosen.has(areaKey(region.id, side)))}
                  onClick={() => {
                    setOpen(false)
                    onChoose([areaKey(region.id, region.sides.find((side) => chosen.has(areaKey(region.id, side))) ?? (region.sides.includes('centre') ? 'centre' : 'left'))])
                  }}
                >
                  {region.label}
                </button>
              ))}
            </fieldset>
          ))}
        </div>
      </Modal>
    </div>
  )
}
