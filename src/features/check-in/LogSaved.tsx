import { Check } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Spark } from '@/components/charts'
import { PainChip } from '@/components/ui/PainChip'
import type { DemoClient, DemoState } from '@/data/demo/model'
import { SUMMARY_DAYS, clientObservations } from '@/data/demo/selectors'
import { areaKey, areaSeries, type CareObservation } from '@/domain/care'
import { practiceDayStart } from '@/lib/dates/practice'
import { placesOf } from './entry'
import { whoSees } from './whoSees'

/** Kept: each place, its score, and the new point at the end of its own curve. */
export function LogSaved({ state, client, saved }: { state: DemoState; client: DemoClient; saved: CareObservation }) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => root.current?.focus({ preventScroll: true }), [])
  const observations = clientObservations(state, client.id)
  const confirmations = state.confirmations.filter((item) => item.clientId === client.id)
  const range = { from: new Date(practiceDayStart(Date.parse(saved.recordedAt), -SUMMARY_DAYS)).toISOString() }
  const places = placesOf(new Map(saved.entries.map((entry) => [areaKey(entry.region, entry.side), { ...entry, observedAt: saved.observedAt }])))
  return (
    <div ref={root} className="log__saved rise" role="status" tabIndex={-1}>
      <h1>
        <span className="log__saved-mark" aria-hidden="true">
          <Check size={22} strokeWidth={2.8} />
        </span>
        Saved to your record
      </h1>
      <ul>
        {places.map(({ areas: [area], label, pain }) => {
          if (!area) return null
          const points = areaSeries(observations, confirmations, area, range).map((point) => ({ at: Date.parse(point.observedAt), value: point.pain }))
          return (
            <li key={area}>
              <span>{label}</span>
              <PainChip score={pain} />
              {points.length > 1 ? <Spark label={`${label} pain`} points={points} /> : null}
            </li>
          )
        })}
      </ul>
      <p>{whoSees(state, client, Date.now())}</p>
      <div className="log__saved-actions">
        <Link className="button button--primary button--lg" to="/client/home">
          Done
        </Link>
        <Link className="link-button" to="/client/progress">
          See my progress
        </Link>
      </div>
    </div>
  )
}
