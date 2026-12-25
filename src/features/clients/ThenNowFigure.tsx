import { changeAmount, type ThenNow } from '@/domain/care'
import './then-now.css'

/** "7 to 2": the first score quiet, the latest one large. Spoken as one sentence. */
export function ThenNowFigure({ trend, size = 'md' }: { trend: ThenNow; size?: 'md' | 'lg' }) {
  const { first, latest, count } = trend
  const changed = count > 1 && first.value !== latest.value
  return (
    <span className={`then-now then-now--${size}`}>
      <span className="visually-hidden">
        {changed ? `From ${first.value} to ${latest.value} out of 10, ${changeAmount(trend).toLocaleLowerCase()}` : `${latest.value} out of 10`}
      </span>
      <span className="num" aria-hidden="true">
        {changed ? (
          <>
            <span className="then-now__was">{first.value}</span> <span className="then-now__to">to</span>{' '}
          </>
        ) : null}
        <strong>{latest.value}</strong>
      </span>
    </span>
  )
}
