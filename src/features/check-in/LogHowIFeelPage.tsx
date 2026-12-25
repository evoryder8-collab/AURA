import { Plus, RefreshCw, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/design-system/Button'
import { clientObservations, getClient } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { areaKey, getRegion, latestByArea, recordedAreas, type AreaKey } from '@/domain/care'
import { useAuth } from '@/features/auth/auth-context'
import { anchorFor, anchorVisible, type FigureFace } from '@/features/body/anchors'
import { BodyStage, type BodyMarker } from '@/features/body/BodyStage'
import { useBodyViews } from '@/features/body/views'
import { AreaCard, AreaRow } from './AreaCard'
import { AreaPicker } from './AreaPicker'
import { LogDetails } from './LogDetails'
import { LogSaved } from './LogSaved'
import { keepDraft, NO_DRAFT, readDraft, type Draft, type When } from './draft'
import { changeSpot, chooseAreas, placesOf, removeSpot, sideChoices, spotAreas, spotLabel, type Entry } from './entry'
import './log.css'

function observedAtFor(when: When, now: Date) {
  if (when === 'now') return undefined
  const date = new Date(now)
  if (when === 'earlier') date.setHours(Math.max(0, now.getHours() - 3), 0, 0, 0)
  else {
    date.setDate(date.getDate() - 1)
    date.setHours(19, 0, 0, 0)
  }
  return date.toISOString()
}

/** Tap the place, slide the strength, done. The figure answers while the finger moves. */
export function LogHowIFeelPage() {
  const clientId = useAuth().demoClientId ?? ''
  const handed = useLocation().state as { from?: string; preset?: readonly string[]; pain?: number } | null
  const navigate = useNavigate()
  const state = useDemoStore()
  const client = getClient(state, clientId)
  const figure = client?.figure ?? 'female'
  const height = useBodyViews(figure)?.size.height ?? 1.72
  const observations = useMemo(() => clientObservations(state, clientId), [state, clientId])
  const latest = useMemo(() => latestByArea(observations, []), [observations])
  const recent = useMemo(() => placesOf(latest, recordedAreas(observations)).slice(0, 4), [observations, latest])
  const goal = state.goals.find((item) => item.clientId === clientId && item.status === 'active')

  const faceOf = (areas: readonly AreaKey[]): FigureFace =>
    areas.some((area) => {
      const anchor = anchorFor(figure, area)
      return anchor && !anchorVisible(anchor, 'front')
    })
      ? 'back'
      : 'front'

  const [draft, setDraft] = useState<Draft>(() => {
    const kept = readDraft(clientId, Date.now())
    return handed?.preset ? { ...kept, entry: chooseAreas(kept.entry, handed.preset, handed.pain) } : kept
  })
  const { spots, active: activeId } = draft.entry
  const active = spots.find((spot) => spot.id === activeId)
  // It opens on the side where something was last felt.
  const [face, setFace] = useState<FigureFace>(() => faceOf(active ? spotAreas(active) : (recent[0]?.areas ?? [])))
  const [slide, setSlide] = useState<number | null>(null)
  const [error, setError] = useState('')
  const tray = useRef<HTMLDivElement>(null)
  const [savedId, setSavedId] = useState<string | null>(null)
  const saved = state.observations.find((item) => item.id === savedId)

  useEffect(() => {
    keepDraft(clientId, saved ? NO_DRAFT : draft, Date.now())
  }, [clientId, draft, saved])

  // The choice handed over from Home is in the draft now. Left in the page's history, a reload would apply it again.
  useEffect(() => {
    if (handed?.preset) void navigate('.', { replace: true, state: handed.from ? { from: handed.from } : null })
  }, [handed, navigate])

  if (!client) return null

  const change = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }))
  const setEntry = (next: (entry: Entry) => Entry) => {
    setError('')
    setSlide(null)
    setDraft((current) => ({ ...current, entry: next(current.entry) }))
  }
  const choose = (areas: readonly AreaKey[]) => {
    setFace((current) => (areas.every((area) => anchorVisible(anchorFor(figure, area) ?? { surface: 'edge' }, current)) ? current : faceOf(areas)))
    setEntry((entry) => chooseAreas(entry, areas))
  }
  // The control that was used has just left the page, so the keyboard and the screen reader go on at the next one.
  const goOn = () => requestAnimationFrame(() => (tray.current?.querySelector<HTMLElement>('.log-area input') ?? tray.current)?.focus({ preventScroll: true }))

  const markers: BodyMarker[] = spots.flatMap((spot) => {
    const pain = spot.id === activeId && slide !== null ? slide : spot.pain
    return spotAreas(spot).map((area) => ({
      area,
      pain: pain ?? 0,
      label: spotLabel(spot),
      tone: pain === null ? ('selected' as const) : ('default' as const),
      ...(pain === null ? { scoreLabel: '?' } : {}),
    }))
  })
  const previous = active && spotAreas(active).flatMap((area) => latest.get(area) ?? [])[0]
  // Where the active place stands between head and feet, so the window can keep it in sight.
  const focus = active ? 1 - (anchorFor(figure, spotAreas(active)[0] ?? 'head:centre')?.position[1] ?? 0) / height : 0

  const save = () => {
    const missing = spots.find((spot) => spot.pain === null)
    if (missing) {
      setError(`Choose a score for ${spotLabel(missing)}. Zero is fine if it feels fine.`)
      return
    }
    const observedAt = observedAtFor(draft.when, new Date())
    try {
      setSavedId(
        state.logObservation({
          clientId,
          source: 'home',
          selections: spots.map(({ region, side, pain }) => ({ region, side, pain: pain ?? 0 })),
          ...(observedAt ? { observedAt } : {}),
          ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
          ...(goal && draft.ease !== null ? { goalScore: { goalId: goal.id, score: draft.ease } } : {}),
        }),
      )
    } catch {
      setError('This could not be saved. Everything you entered is still here, so please try again.')
    }
  }

  return (
    <main id="main-content" className="log" data-step={saved ? 'saved' : active ? 'score' : 'pick'}>
      {saved ? null : (
        <header className="log__top">
          <Link to={handed?.from ?? '/client/home'} className="icon-button" aria-label="Close">
            <X size={20} aria-hidden="true" />
          </Link>
          <h1>Where do you feel it?</h1>
        </header>
      )}

      <section className="log__stage" aria-label="Your body" style={{ '--focus': focus } as CSSProperties}>
        <div className="log__body">
          <BodyStage
            figure={figure}
            face={face}
            variant="picker"
            callouts={false}
            markers={markers}
            label={`Your body from the ${face}${saved ? '' : '. Tap a spot to add it'}`}
            onPick={
              saved
                ? undefined
                : (anchor) => {
                    const { sides } = getRegion(anchor.region)
                    choose([areaKey(anchor.region, sides.includes(anchor.side) ? anchor.side : (sides[0] ?? 'centre'))])
                  }
            }
          />
        </div>
        {saved ? null : (
          <button type="button" className="log__turn" onClick={() => setFace(face === 'front' ? 'back' : 'front')}>
            <RefreshCw size={20} aria-hidden="true" />
            Turn<span className="visually-hidden"> the body to see the {face === 'front' ? 'back' : 'front'}</span>
          </button>
        )}
      </section>

      <div ref={tray} className="log__tray" tabIndex={-1}>
        {saved ? (
          <LogSaved state={state} client={client} saved={saved} />
        ) : (
          <>
            {active ? (
              <AreaCard
                key={active.id}
                spot={active}
                sides={sideChoices(spots, active)}
                previous={previous}
                slide={slide}
                onSlide={setSlide}
                onPain={(pain) => setEntry((entry) => changeSpot(entry, active.id, { pain }))}
                onSide={(side) => setEntry((entry) => changeSpot(entry, active.id, { side }))}
                onRemove={() => {
                  setEntry((entry) => removeSpot(entry, active.id))
                  goOn()
                }}
              />
            ) : null}
            {spots.length > (active ? 1 : 0) ? (
              <section className="log__rows" aria-label="Also in this entry">
                {spots.map((spot) =>
                  spot === active ? null : (
                    <AreaRow
                      key={spot.id}
                      spot={spot}
                      onOpen={() => {
                        setFace(faceOf(spotAreas(spot)))
                        setEntry((entry) => ({ ...entry, active: spot.id }))
                        goOn()
                      }}
                      onRemove={() => {
                        setEntry((entry) => ({ ...removeSpot(entry, spot.id), active: entry.active }))
                        goOn()
                      }}
                    />
                  ),
                )}
              </section>
            ) : null}
            {active ? null : (
              <AreaPicker
                recent={recent}
                chosen={new Set(spots.flatMap(spotAreas))}
                onChoose={(areas) => {
                  choose(areas)
                  goOn()
                }}
              />
            )}
            {spots.length ? (
              <>
                <div className="log__quiet">
                  {active && previous && previous.pain > 0 ? (
                    <button
                      type="button"
                      className="log__fine"
                      aria-pressed={active.pain === 0}
                      onClick={() => setEntry((entry) => changeSpot(entry, active.id, { pain: 0 }))}
                    >
                      Feels fine now
                    </button>
                  ) : null}
                  <LogDetails draft={draft} goal={goal?.wording ?? null} onChange={change} />
                </div>
                <footer className="log__save">
                  {error ? (
                    <p className="form-error" role="alert">
                      {error}
                    </p>
                  ) : null}
                  <Button size="lg" onClick={save}>
                    {spots.length > 1 ? `Save ${spots.length} areas` : 'Save'}
                  </Button>
                  {active && active.pain !== null ? (
                    <Button
                      size="lg"
                      variant="secondary"
                      icon={<Plus size={18} aria-hidden="true" />}
                      onClick={() => {
                        setEntry((entry) => ({ ...entry, active: null }))
                        goOn()
                      }}
                    >
                      Another spot
                    </Button>
                  ) : null}
                </footer>
              </>
            ) : null}
          </>
        )}
      </div>
    </main>
  )
}
