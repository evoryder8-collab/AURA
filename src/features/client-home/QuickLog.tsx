import { Check } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/design-system/Button'
import { Card } from '@/components/design-system/Card'
import { useDemoStore } from '@/data/demo/store'
import { parseAreaKey } from '@/domain/care'
import { HeatScale } from '@/features/check-in/HeatScale'
import type { AreaStory } from '@/data/demo/selectors'

/** Today's entry without leaving Home: slide, and the figure above answers; one tap keeps it. */
export function QuickLog({ clientId, story, onTry, onSaved }: { clientId: string; story: AreaStory; onTry: (pain: number | null) => void; onSaved: () => void }) {
  const logObservation = useDemoStore((state) => state.logObservation)
  const [pain, setPain] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  const several = story.areas.length > 1
  const place = story.label.toLocaleLowerCase()

  const save = () => {
    if (pain === null) return
    try {
      logObservation({
        clientId,
        source: 'home',
        selections: story.areas.flatMap((area) => {
          const parsed = parseAreaKey(area)
          return parsed ? [{ ...parsed, pain }] : []
        }),
      })
      onSaved()
    } catch {
      setFailed(true)
    }
  }

  return (
    <Card as="section" className="quick-log" aria-labelledby="quick-log-title">
      <h2 id="quick-log-title" className="title-md">
        How {several ? 'are' : 'is'} your {place} today?
      </h2>
      <HeatScale
        label={`Pain in ${story.label}, 0 to 10`}
        value={pain}
        onSlide={(value) => onTry(value ?? pain)}
        onChange={(value) => {
          setPain(value)
          onTry(value)
        }}
      />
      {failed ? (
        <p className="form-error" role="alert">
          This could not be saved. Your score is still here, so please try again.
        </p>
      ) : null}
      <div className="quick-log__actions">
        {pain === null ? null : <Button onClick={save}>Save</Button>}
        <Link className={pain === null ? 'link-button' : 'button button--secondary button--md'} to="/client/log" state={{ from: '/client/home', ...(pain === null ? {} : { preset: story.areas, pain }) }}>
          {pain === null ? 'Somewhere else' : 'Add more'}
        </Link>
      </div>
    </Card>
  )
}

export function QuickLogSaved({ sentence }: { sentence: string }) {
  return (
    <Card as="section" className="quick-log quick-log--saved" role="status">
      <span className="quick-log__mark" aria-hidden="true">
        <Check size={22} strokeWidth={2.8} />
      </span>
      <p>
        <strong>Saved</strong> {sentence}
      </p>
    </Card>
  )
}
