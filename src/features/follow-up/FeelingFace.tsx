import type { SessionResponse } from '@/domain/care'
import './feeling.css'

/** A face that says the answer before its words do. Decorative: the words always stand beside it. */
export function FeelingFace({ response, size = 44 }: { response: SessionResponse; size?: number }) {
  const bend = response * 4.2
  return (
    <svg className="feeling" data-way={response > 0 ? 'up' : response < 0 ? 'down' : 'same'} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="23" />
      {response === 2 ? (
        <path d="M13 26.5 Q24 31 35 26.5 Q33 39 24 39 Q15 39 13 26.5 Z" data-open />
      ) : (
        <path d={`M14.5 ${31 - bend / 2} Q24 ${31 + bend} 33.5 ${31 - bend / 2}`} />
      )}
      {[16.5, 31.5].map((x) => (
        <ellipse key={x} cx={x} cy="19.5" rx="2.5" ry="3" />
      ))}
    </svg>
  )
}
