import { ArrowLeft, FlipVertical2, Play, RotateCcw, RotateCw, Square, TimerOff, TimerReset } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '@/components/design-system/Button'
import { Modal } from '@/components/design-system/Modal'
import { painRamp } from '@/components/ui/pain'
import { env } from '@/config/env'
import {
  areaLabel,
  finishSummary,
  leftRunning,
  rotateTable,
  sessionClock,
  type SessionPainPoint,
  type TableRotation,
} from '@/domain/care'
import { getAppointment, getClient, sessionPointsFor } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { useAuth } from '@/features/auth/auth-context'
import { BodyStage, type BodyMarker } from '@/features/body/BodyStage'
import { anchorFor, anchorVisible, type FigureFace } from '@/features/body/anchors'
import { fmtDay, fmtTime, minutesLabel, relativeDay, relativeWhen, spanLabel, whenPhrase } from '@/lib/formatting/time'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { canRunSession } from './sessionAccess'
import { useWakeLock } from './useWakeLock'
import './session.css'

const ORIENTATION_KEY = 'aura-table-orientation-v1'

function readOrientation(): TableRotation | null {
  try {
    const value = Number(localStorage.getItem(ORIENTATION_KEY))
    return value === 0 || value === 90 || value === 180 || value === 270 ? value : null
  } catch {
    return null
  }
}

function defaultOrientation(): TableRotation {
  return typeof window !== 'undefined' && window.innerWidth > window.innerHeight ? 270 : 0
}

/** Re-renders every second, aligned to the wall clock, so the display never drifts. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    let timer = 0
    const tick = () => {
      setNow(Date.now())
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000) + 5)
    }
    tick()
    const onVisible = () => document.visibilityState === 'visible' && setNow(Date.now())
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active])
  return now
}

function markerDetail(point: SessionPainPoint, now: number) {
  if (point.status === 'unconfirmed') return relativeWhen(point.observedAt, now)
  if (point.status === 'confirmed') return `${relativeDay(point.observedAt, now)} · confirmed`
  if (point.status === 'new') return 'New today'
  return 'Updated today'
}

export function SessionModePage() {
  const { appointmentId } = useParams()
  const auth = useAuth()
  const navigate = useNavigate()
  const state = useDemoStore()
  const appointment = getAppointment(state, appointmentId)
  const client = getClient(state, appointment?.clientId)
  const allowed = canRunSession(appointment, auth.demoTherapistId)

  const [rotation, setRotation] = useState<TableRotation>(() => readOrientation() ?? defaultOrientation())
  const [face, setFace] = useState<FigureFace>('front')
  const [confirmFinish, setConfirmFinish] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const startedAt = appointment?.session?.startedAt
  const finishedAt = appointment?.session?.finishedAt
  const running = Boolean(startedAt && !finishedAt)
  const now = useNow(true)
  // A phone held either way: the body's frame is too small for more than one label beside it.
  const phone = useMediaQuery('(max-width: 480px), (max-height: 480px)')
  useWakeLock(running)
  // A short phone scrolls this screen; it opens at the top whatever the previous screen's scroll was.
  useLayoutEffect(() => {
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0
  }, [])

  /** Remembered on this device only once the therapist has chosen it. */
  const turnTable = (direction: 1 | -1) =>
    setRotation((value) => {
      const next = rotateTable(value, direction)
      try {
        localStorage.setItem(ORIENTATION_KEY, String(next))
      } catch {
        // Orientation is a convenience; the session works without storage.
      }
      return next
    })

  useEffect(() => {
    if (finishedAt && appointment) navigate(`/therapist/session/${appointment.id}/finish`, { replace: true })
  }, [finishedAt, appointment, navigate])

  const points = useMemo(() => (appointment ? sessionPointsFor(state, appointment) : []), [state, appointment])

  if (!allowed || !client) {
    return (
      <main id="main-content" className="session session--missing">
        <p className="empty">This session isn’t available to you.</p>
        <Link to="/therapist/today" className="back-link">
          <ArrowLeft size={18} aria-hidden="true" /> Today
        </Link>
      </main>
    )
  }

  const clock = startedAt ? sessionClock(startedAt, appointment.durationMinutes, now) : null
  const extra = clock?.phase === 'extra'
  const markers: BodyMarker[] = points.map((point) => ({
    area: point.area,
    pain: point.pain,
    label: areaLabel(point.region, point.side),
    detail: markerDetail(point, now),
    tone: point.status === 'unconfirmed' ? 'muted' : 'default',
  }))
  // A phone has room for one label beside the body. Several are listed under it, and each point carries its score.
  const listed = phone && markers.length > 1
  const unconfirmed = !appointment.arrival
  const latestReport = points.reduce<string | null>((latest, point) => (latest && latest > point.observedAt ? latest : point.observedAt), null)
  // A device clock behind the recorded start (clock skew, another device) must never break the screen.
  const summarySoFar =
    startedAt && now >= new Date(startedAt).getTime()
      ? finishSummary(startedAt, new Date(now).toISOString(), appointment.durationMinutes)
      : null
  const abandoned = Boolean(summarySoFar && leftRunning(summarySoFar))
  // A timer nobody stopped shows how long it has run ("7 days"), not thousands of extra minutes.
  const display = abandoned && summarySoFar ? spanLabel(summarySoFar.actualMinutes) : (clock?.display ?? `${appointment.durationMinutes}:00`)

  return (
    <main id="main-content" className={`session${extra ? ' is-extra' : ''}${running ? ' is-running' : ''}`}>
      <header className="session__bar">
        <Link to="/therapist/today" className="back-link">
          <ArrowLeft size={18} aria-hidden="true" /> Today
        </Link>
        <p className="session__who">
          <strong>{client.displayName}</strong>
          <span>
            {appointment.sessionType} · booked {minutesLabel(appointment.durationMinutes)}
          </span>
        </p>
      </header>

      <div className="session__clock" aria-live="off">
        <p className="session__clock-label">
          {abandoned ? 'Timer left running' : extra ? 'Extra care' : running ? 'Remaining' : `${appointment.durationMinutes}-minute booking`}
        </p>
        <p
          className="session__time num"
          role="timer"
          aria-label={abandoned ? `Timer left running for ${display}` : extra ? `Extra care ${display}` : `${display} remaining`}
        >
          {display}
        </p>
        {running && startedAt ? (
          <p className="session__clock-meta">
            {abandoned
              ? `Started ${fmtDay(startedAt)} at ${fmtTime(startedAt)}`
              : `Started ${fmtTime(startedAt)} · ends ${fmtTime(new Date(startedAt).getTime() + appointment.durationMinutes * 60_000)}`}
          </p>
        ) : null}
      </div>

      <section className="session__stage" aria-label="Pain points on the body">
        <div className="session__figure">
          <BodyStage
            figure={client.figure}
            face={face}
            rotation={rotation}
            markers={markers}
            variant="session"
            callouts={!listed}
            label={`${client.preferredName} lying ${face === 'front' ? 'face up' : 'face down'}, head towards the head of the table`}
          />
          <HeadOfTable rotation={rotation} />
        </div>
        {!markers.length ? <p className="session__none">No areas of discomfort reported for today.</p> : null}
        {listed ? (
          // Sighted reading only: the figure's own description already names every point for screen readers.
          <ul className="session__points" aria-hidden="true">
            {markers.map((marker) => {
              const anchor = anchorFor(client.figure, marker.area)
              const hidden = anchor ? !anchorVisible(anchor, face) : false
              return (
                <li
                  key={marker.area}
                  className={hidden ? 'is-hidden-side' : undefined}
                  style={{ '--pain': painRamp(marker.pain) } as CSSProperties}
                >
                  <b className="num">{marker.scoreLabel ?? marker.pain}</b>
                  <span>{marker.label}</span>
                  {hidden ? <em>{face === 'front' ? 'on the back' : 'on the front'}</em> : null}
                  {marker.detail ? <small>{marker.detail}</small> : null}
                </li>
              )
            })}
          </ul>
        ) : null}
        {unconfirmed ? (
          <div className="session__unconfirmed" role="note">
            <p>
              <strong>{latestReport ? `Latest report ${whenPhrase(latestReport, now)}` : 'No recent report'}</strong>{' '}
              <span>Not yet confirmed at arrival.</span>
            </p>
            <Link to={`/therapist/arrival/${appointment.id}`}>Begin arrival</Link>
          </div>
        ) : null}
      </section>

      <div className="session__controls">
        <div className="session__orient" role="group" aria-label="Table orientation">
          <button type="button" className="session__tool" onClick={() => turnTable(-1)}>
            <RotateCcw size={22} aria-hidden="true" />
            <span>Turn left</span>
          </button>
          <button type="button" className="session__tool session__tool--flip" onClick={() => setFace((value) => (value === 'front' ? 'back' : 'front'))} aria-label={`${face === 'front' ? 'Face up' : 'Face down'}. Flip to ${face === 'front' ? 'face down' : 'face up'}`}>
            <FlipVertical2 size={22} aria-hidden="true" />
            <span>{face === 'front' ? 'Face up' : 'Face down'}</span>
          </button>
          <button type="button" className="session__tool" onClick={() => turnTable(1)}>
            <RotateCw size={22} aria-hidden="true" />
            <span>Turn right</span>
          </button>
        </div>

        {!startedAt ? (
          <Button size="lg" fullWidth icon={<Play size={20} />} onClick={() => state.startSession(appointment.id)}>
            Start session
          </Button>
        ) : (
          <div className="session__actions">
            <Button size="lg" fullWidth variant="secondary" icon={<Square size={18} />} onClick={() => setConfirmFinish(true)}>
              Finish
            </Button>
            <Button size="lg" variant="ghost" icon={<TimerOff size={18} />} aria-label="Reset timer" onClick={() => setConfirmReset(true)}>
              Reset
            </Button>
          </div>
        )}

        {env.demoMode && running ? (
          <div className="session__testclock" role="group" aria-label="Test clock for the synthetic demo">
            <span>
              <TimerReset size={15} aria-hidden="true" /> Demo test clock
            </span>
            <button type="button" onClick={() => state.advanceSessionClock(appointment.id, 1)}>
              +1 min
            </button>
            <button type="button" onClick={() => state.advanceSessionClock(appointment.id, 10)}>
              +10 min
            </button>
          </div>
        ) : null}
      </div>

      <Modal
        open={confirmFinish}
        onOpenChange={setConfirmFinish}
        title="Finish this session?"
        description={summarySoFar ? `Booked ${minutesLabel(summarySoFar.bookedMinutes)} · ${spanLabel(summarySoFar.actualMinutes)} so far` : undefined}
      >
        <div className="stack">
          {abandoned ? (
            <p className="lead">This timer was left running. Next you’ll set when the session really ended; none of the extra time counts until you do.</p>
          ) : summarySoFar && summarySoFar.extraMinutes > 0 ? (
            <p className="lead">That includes {minutesLabel(summarySoFar.extraMinutes)} of extra care. You’ll confirm it next.</p>
          ) : null}
          <Button
            size="lg"
            fullWidth
            onClick={() => {
              state.finishSession(appointment.id)
              setConfirmFinish(false)
            }}
          >
            Finish and review time
          </Button>
          <Button variant="ghost" fullWidth onClick={() => setConfirmFinish(false)}>
            Keep going
          </Button>
        </div>
      </Modal>

      <Modal
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Are you sure you want to reset the timer?"
        description={
          summarySoFar
            ? `The clock goes back to ${appointment.durationMinutes}:00 and the ${minutesLabel(summarySoFar.actualMinutes)} on it ${summarySoFar.actualMinutes === 1 ? 'is' : 'are'} discarded.`
            : undefined
        }
      >
        <div className="stack">
          <p className="lead">The reset is recorded in the practice activity log with your name and the time.</p>
          <Button
            size="lg"
            fullWidth
            variant="danger"
            onClick={() => {
              state.resetSession(appointment.id, auth.demoTherapistId ?? appointment.therapistId)
              setConfirmReset(false)
            }}
          >
            Yes, reset the timer
          </Button>
          <Button variant="ghost" fullWidth onClick={() => setConfirmReset(false)}>
            Keep going
          </Button>
        </div>
      </Modal>
    </main>
  )
}

function HeadOfTable({ rotation }: { rotation: TableRotation }) {
  const position = { 0: 'top', 90: 'right', 180: 'bottom', 270: 'left' }[rotation]
  return (
    <span className={`session__head session__head--${position}`} aria-hidden="true">
      Head of table
    </span>
  )
}
