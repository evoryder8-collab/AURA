import { Search } from 'lucide-react'
import { useId, useState } from 'react'
import { CometField, type FieldComet } from '@/components/charts'
import type { ClientSummary, PracticeOverview } from '@/data/demo/selectors'
import { practiceOverview, practiceWords, SUMMARY_DAYS } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { looksFirst } from '@/domain/care'
import { useAuth } from '@/features/auth/auth-context'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useNow } from '@/lib/useNow'
import { ClientRow } from './ClientRow'
import './clients-list.css'

export function ClientsPage() {
  const auth = useAuth()
  const therapistId = auth.demoTherapistId ?? ''
  const state = useDemoStore()
  const now = useNow(state)
  const [query, setQuery] = useState('')
  const searchId = useId()
  // On a phone the chart of everyone fills a screen, so whoever needs a look first stands above it.
  const phone = useMediaQuery('(max-width: 759px)')

  const practice = practiceOverview(state, therapistId, now)
  const { clients } = practice
  const words = practiceWords(practice.counts)
  const needle = query.trim().toLocaleLowerCase()
  const results = needle ? clients.filter(({ client }) => client.displayName.toLocaleLowerCase().includes(needle)) : clients
  const first = results.filter((item) => looksFirst(item.attention))
  const then = results.filter((item) => !looksFirst(item.attention))
  const list = (items: readonly ClientSummary[]) => (
    <ul className="client-list">
      {items.map((summary) => (
        <li key={summary.client.id}>
          <ClientRow summary={summary} state={state} therapistId={therapistId} now={now} />
        </li>
      ))}
    </ul>
  )

  return (
    <div className="page clients-page">
      <header className="clients-page__top rise">
        <h1 className="title-lg">Clients</h1>
        <div className="client-search">
          <label htmlFor={searchId} className="visually-hidden">
            Search your clients
          </label>
          <Search size={20} aria-hidden="true" />
          <input
            id={searchId}
            className="input"
            type="search"
            placeholder="Search by name"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </header>
      <p className="visually-hidden" role="status" aria-live="polite">
        {needle ? `${results.length} of ${clients.length} clients match.` : ''}
      </p>

      {needle || !words.compared ? null : (
        <section className="card card--hero practice rise" aria-labelledby="practice-title">
          <div>
            <h2 id="practice-title" className="practice__answer">
              <strong>{practice.counts.better}</strong> {words.better}
            </h2>
            {words.rest.length ? <p className="practice__rest">{words.rest.join(', ')}</p> : null}
            {phone ? null : <p className="practice__basis">Pain in each client’s main area, first entry to latest, last {SUMMARY_DAYS} days</p>}
          </div>
          {phone ? null : <Everyone practice={practice} />}
        </section>
      )}

      {clients.length === 0 ? (
        <div className="empty">
          <strong>No clients are assigned to you yet.</strong>
          <span>Clients appear here once they are added to your care.</span>
        </div>
      ) : results.length === 0 ? (
        <div className="empty">
          <strong>No client matches “{query.trim()}”.</strong>
          <span>Check the spelling or clear the search.</span>
        </div>
      ) : (
        <>
          {first.length ? (
            <section className="card clients-page__list" aria-labelledby="look-first">
              <h2 id="look-first" className="title-md">
                Look at these first
              </h2>
              {list(first)}
            </section>
          ) : null}
          {phone && !needle && words.compared ? (
            <section className="card practice" aria-labelledby="everyone">
              <div>
                <h2 id="everyone" className="title-md">
                  Everyone, first entry to latest
                </h2>
                <p className="practice__basis">Pain in each client’s main area, last {SUMMARY_DAYS} days</p>
              </div>
              <Everyone practice={practice} />
            </section>
          ) : null}
          {then.length ? (
            <section className="card clients-page__list" aria-labelledby="by-visit">
              <h2 id="by-visit" className="title-md">
                {first.length ? 'Everyone else, by next visit' : 'By next visit'}
              </h2>
              {list(then)}
            </section>
          ) : null}
        </>
      )}
    </div>
  )
}

/** Every client from their first score to their latest. */
function Everyone({ practice: { clients, counts } }: { practice: PracticeOverview }) {
  const group = (polarity: 'better' | 'same' | 'worse'): FieldComet[] =>
    clients
      .flatMap(({ client, trend }) =>
        trend && trend.count > 1 && trend.polarity === polarity
          ? [{ id: client.id, name: client.preferredName, first: trend.first.value, latest: trend.latest.value }]
          : [],
      )
      .sort((a, b) => a.latest - a.first - (b.latest - b.first) || a.latest - b.latest)
  const { better, rest } = practiceWords(counts)
  return (
    <CometField
      label={`${[`${counts.better} ${better}`, ...rest].join(', ')}. Each client’s scores are in the lists on this page.`}
      groups={[group('better'), group('same'), group('worse')]}
    />
  )
}
