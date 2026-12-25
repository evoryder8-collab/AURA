import { assetUrl } from '@/components/ui/assets'
import { Portrait } from '@/components/ui/Portrait'
import type { DemoTherapist } from '@/data/demo/model'
import './therapist-face.css'

/** Head and shoulders of the therapist, beside words that name them. What it stands in sets its width as `--face`. */
export function TherapistFace({ therapist }: { therapist: DemoTherapist | undefined }) {
  return therapist?.portrait ? (
    <span className="therapist-face" aria-hidden="true">
      <img src={assetUrl(therapist.portrait.hero)} alt="" decoding="async" />
    </span>
  ) : (
    <Portrait name={therapist?.displayName ?? ''} size="xl" className="therapist-monogram" />
  )
}
