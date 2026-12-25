import { ArrowLeft, Check, Minus, Plus } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Button } from '@/components/design-system/Button'
import { Input, Select, Textarea } from '@/components/design-system/FormField'
import { Ranges } from '@/components/ui/Ranges'
import { ScoreScale } from '@/components/ui/ScoreScale'
import { Segmented } from '@/components/ui/Segmented'
import {
  MAX_OVERRUN_MINUTES,
  ROM_METHOD_LABEL,
  ROM_MOVEMENTS,
  areaLabel,
  bonusCreditId,
  bonusSummary,
  finishCorrectionProblem,
  finishSummary,
  leftRunning,
  maxBonusMinutes,
  movementLabel,
  type BonusCredit,
  type FinishCorrectionProblem,
  type MeasuredMovement,
  type NoteVisibility,
  type RomMethod,
  type RomMovement,
} from '@/domain/care'
import { suggestBonusCareMinutes } from '@/domain/rules'
import { getAppointment, getClient, getTherapist } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { useAuth } from '@/features/auth/auth-context'
import { bonusSentence, latestBonusCredit } from '@/features/client-home/bonusSentence'
import { addDays, clockTime, serviceName, zonedParts, zonedTimeToUtc } from '@/features/visits/slots'
import { fmtDay, fmtTime, minutesLabel, PRACTICE_TIME_ZONE, spanLabel } from '@/lib/formatting/time'
import { canRunSession, visibleSessionPoints } from './sessionAccess'
import './finish.css'

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })

const CORRECTION_PROBLEM: Record<FinishCorrectionProblem, string> = {
  before_start: 'Enter a time after the session started.',
  in_future: 'That time has not come yet. Enter when the session ended.',
  too_long: `A session can run at most ${MAX_OVERRUN_MINUTES / 60} hours past its booking. Enter when it really ended.`,
}

/** The instant of a clock time on the day the session started, or the next day when it ran past midnight. */
function endInstant(startedAt: string, time: string): string | null {
  const [hours, mins] = time.split(':').map(Number)
  if (hours === undefined || mins === undefined || !Number.isInteger(hours) || !Number.isInteger(mins)) return null
  const start = zonedParts(startedAt, PRACTICE_TIME_ZONE)
  const minutes = hours * 60 + mins
  const day = minutes > start.minutes ? start.dayKey : addDays(start.dayKey, 1)
  return new Date(zonedTimeToUtc(day, minutes, PRACTICE_TIME_ZONE)).toISOString()
}

export function FinishSessionPage() {
  const { appointmentId } = useParams()
  const auth = useAuth()
  const navigate = useNavigate()
  const state = useDemoStore()
  const appointment = getAppointment(state, appointmentId)
  const client = getClient(state, appointment?.clientId)
  const therapist = getTherapist(state, appointment?.therapistId)
  const summary = appointment?.session?.summary
  const confirmed = state.bonusCredits.find((credit) => credit.id === bonusCreditId(appointment?.id ?? ''))
  const limit = summary ? maxBonusMinutes(summary) : 0
  // Seeded by the documented threshold rule: under 3 extra minutes suggests 0, and it can be raised.
  const [chosen, setMinutes] = useState(() =>
    summary ? suggestBonusCareMinutes(summary.actualMinutes, summary.bookedMinutes).suggestedConfirmationMinutes : 0,
  )
  const minutes = Math.min(chosen, limit)
  const [stiffness, setStiffness] = useState<Record<string, number | null>>({})
  const [rom, setRom] = useState<{ movement: RomMovement; side: 'left' | 'right'; degrees: string; method: RomMethod }>({
    movement: 'neck_rotation',
    side: 'left',
    degrees: '',
    method: 'goniometer',
  })
  const [note, setNote] = useState('')
  const [visibility, setVisibility] = useState<NoteVisibility>('private')
  const [saved, setSaved] = useState<string[]>([])
  const session = appointment?.session
  const abandoned = Boolean(summary && leftRunning(summary))
  // A timer left running most likely ended with the booking; a timer stopped a little late starts from its stop.
  const [endTime, setEndTime] = useState(() => {
    if (!session || !summary) return ''
    const start = zonedParts(session.startedAt, PRACTICE_TIME_ZONE).minutes
    return clockTime(abandoned ? (start + summary.bookedMinutes) % 1440 : zonedParts(session.finishedAt ?? session.startedAt, PRACTICE_TIME_ZONE).minutes)
  })
  const [endError, setEndError] = useState('')
  const [endSaved, setEndSaved] = useState('')

  if (!canRunSession(appointment, auth.demoTherapistId)) {
    return (
      <div className="page">
        <p className="empty">This session isn’t available to you.</p>
      </div>
    )
  }
  if (!summary) return <Navigate to={`/therapist/session/${appointment.id}`} replace />

  const points = visibleSessionPoints(state, appointment)
  // The client's home sentence, built by the same calls from the ledger as it will be once confirmed.
  const draft: BonusCredit = {
    id: bonusCreditId(appointment.id),
    appointmentId: appointment.id,
    clientId: appointment.clientId,
    therapistId: appointment.therapistId,
    minutes,
    bookedMinutes: summary.bookedMinutes,
    actualMinutes: summary.actualMinutes,
    visitDate: appointment.session?.startedAt ?? appointment.startsAt,
    confirmedAt: new Date().toISOString(),
  }
  const ledger = bonusSummary(confirmed ? state.bonusCredits : [...state.bonusCredits, draft], appointment.clientId)
  const shown = latestBonusCredit(ledger)
  const shownTherapist = getTherapist(state, shown?.therapistId)
  const preview = shown && shownTherapist ? bonusSentence(shown, ledger, shownTherapist, Date.now()) : ''

  const correctEnd = () => {
    const startedAt = appointment.session?.startedAt
    const end = startedAt ? endInstant(startedAt, endTime) : null
    const problem = startedAt && end ? finishCorrectionProblem(startedAt, end, appointment.durationMinutes, Date.now()) : 'before_start'
    setEndSaved('')
    if (!startedAt || !end || problem) return setEndError(CORRECTION_PROBLEM[problem ?? 'before_start'])
    state.correctSessionFinish(appointment.id, end, auth.demoTherapistId ?? appointment.therapistId)
    const corrected = finishSummary(startedAt, end, appointment.durationMinutes)
    setMinutes(suggestBonusCareMinutes(corrected.actualMinutes, corrected.bookedMinutes).suggestedConfirmationMinutes)
    setEndError('')
    setEndSaved(`End time set to ${fmtTime(end)}: ${minutesLabel(corrected.actualMinutes)} in all. Recorded in the activity log.`)
  }
  const endForm = (
    <div className="finish__end">
      <label className="field">
        <span className="field__label">Session ended at</span>
        <Input type="time" className="input num" value={endTime} onChange={(event) => setEndTime(event.target.value)} />
      </label>
      <Button variant="secondary" onClick={correctEnd}>
        Set end time
      </Button>
      {endError ? (
        <p className="form-error" role="alert">
          {endError}
        </p>
      ) : null}
    </div>
  )

  const saveMeasures = () => {
    const done: string[] = []
    for (const point of points) {
      const value = stiffness[point.area]
      if (value !== undefined && value !== null) {
        state.recordStiffness(appointment.id, point.area, value)
        done.push(`${areaLabel(point.region, point.side)} stiffness ${value}/10`)
      }
    }
    const degrees = Number(rom.degrees)
    if (rom.degrees && Number.isFinite(degrees) && degrees >= 0 && degrees <= 200) {
      const { movement } = rom
      const measured: MeasuredMovement = movement === 'trunk_flexion' ? { movement, side: 'centre' } : { movement, side: rom.side }
      state.recordRom({ appointmentId: appointment.id, ...measured, degrees, method: rom.method })
      done.push(`${movementLabel(measured)} ${degrees}°`)
      setRom((current) => ({ ...current, degrees: '' }))
    }
    if (note.trim() && client && therapist) {
      state.addNote({ clientId: client.id, therapistId: therapist.id, visibility, body: note, appointmentId: appointment.id })
      done.push(visibility === 'private' ? 'Private note' : 'Note for a doctor’s report')
      setNote('')
    }
    setSaved(done)
  }

  const startedAt = session?.startedAt ?? appointment.startsAt
  const finishedAt = session?.finishedAt ?? Date.now()
  const short = summary.bookedMinutes - summary.actualMinutes
  const turn = ROM_MOVEMENTS[rom.movement]

  return (
    <div className="page finish">
      <header>
        <Link to="/therapist/today" className="back-link">
          <ArrowLeft size={18} aria-hidden="true" /> Today
        </Link>
        <h1 className="title-lg">Session time</h1>
        <p>
          {client?.displayName}, {serviceName(appointment.sessionType).toLocaleLowerCase()},{' '}
          <span className="num">
            <Ranges text={abandoned ? `started ${fmtDay(startedAt)} at ${fmtTime(startedAt)}` : `${fmtTime(startedAt)}–${fmtTime(finishedAt)}`} />
          </span>
        </p>
      </header>

      <div className="finish__main">
        <section className="finish__time card card--hero" aria-label="Session time">
          {abandoned ? null : (
            <>
              <h2 className="finish__answer">
                {summary.extraMinutes ? (
                  <>
                    <em>{minutesLabel(summary.extraMinutes)}</em> more than booked
                  </>
                ) : short > 0 ? (
                  `${minutesLabel(short)} shorter than booked`
                ) : (
                  'Finished as booked'
                )}
              </h2>
              <div
                className="finish__bar"
                style={
                  {
                    '--given': Math.min(summary.actualMinutes, summary.bookedMinutes) / Math.max(summary.actualMinutes, summary.bookedMinutes),
                    '--extra': summary.extraMinutes / Math.max(summary.actualMinutes, summary.bookedMinutes),
                  } as CSSProperties
                }
                aria-hidden="true"
              >
                <i />
                {summary.extraMinutes ? <i className="is-extra" /> : null}
              </div>
            </>
          )}
          <div className="finish__times">
            <div>
              <span>Booked</span>
              <strong className="num">{summary.bookedMinutes}</strong>
              <span>minutes</span>
            </div>
            {abandoned ? (
              // Not session time: shown as how long the timer ran, with no extra minutes until it is corrected.
              <>
                <div>
                  <span>Timer ran</span>
                  <strong className="num">{spanLabel(summary.actualMinutes).split(/\s/)[0]}</strong>
                  <span>{spanLabel(summary.actualMinutes).split(/\s/)[1]}</span>
                </div>
                <div className="is-extra">
                  <span>Extra</span>
                  <strong className="num" aria-label="not set">
                    –
                  </strong>
                  <span>set the end time</span>
                </div>
              </>
            ) : (
              <>
                <div>
                  <span>Actual</span>
                  <strong className="num">{summary.actualMinutes}</strong>
                  <span>minutes</span>
                </div>
                <div className="is-extra">
                  <span>Extra</span>
                  <strong className="num">{summary.extraMinutes}</strong>
                  <span>minutes</span>
                </div>
              </>
            )}
          </div>
          {confirmed || abandoned ? null : (
            <details className="finish__late">
              <summary>Stopped the timer late? Correct the end time</summary>
              <p>The corrected time replaces the timer’s, and the correction is recorded in the activity log.</p>
              {endForm}
            </details>
          )}
          <p role="status" className="finish__saved">
            {endSaved}
          </p>
        </section>

        {!confirmed && abandoned ? (
          <section className="card card--concern finish__correct" aria-labelledby="correct-title">
            <h2 id="correct-title" className="title-md">
              This timer was left running
            </h2>
            <p>
              It ran for {spanLabel(summary.actualMinutes)} and was stopped on {fmtDay(finishedAt)} at {fmtTime(finishedAt)}. Set when the
              session really ended. {client?.preferredName} sees no session time or extra care from this visit until you do, and the
              correction is recorded in the activity log.
            </p>
            {endForm}
          </section>
        ) : null}

        <section className="finish__bonus card card--gold" aria-labelledby="bonus-title">
          <h2 id="bonus-title" className="title-md">
            Extra care to give
          </h2>
          {confirmed ? (
            <p className="finish__confirmed" role="status">
              <Check size={22} aria-hidden="true" /> {minutesLabel(confirmed.minutes)} confirmed for {client?.preferredName}. This visit counts once.
            </p>
          ) : abandoned ? (
            <p>Set when the session really ended, above, before confirming extra care.</p>
          ) : (
            <>
              <p>Confirm the extra time you gave, or adjust it.</p>
              <div className="finish__stepper">
                <button type="button" className="icon-button" aria-label="One minute less" onClick={() => setMinutes(Math.max(0, minutes - 1))}>
                  <Minus size={24} aria-hidden="true" />
                </button>
                <label>
                  <span className="visually-hidden">Extra care in minutes</span>
                  <input
                    className="input num"
                    inputMode="numeric"
                    value={minutes}
                    onChange={(event) => {
                      const value = Number(event.target.value.replace(/\D/g, ''))
                      setMinutes(Number.isFinite(value) ? Math.min(limit, value) : 0)
                    }}
                  />
                </label>
                <button type="button" className="icon-button" aria-label="One minute more" onClick={() => setMinutes(Math.min(limit, minutes + 1))}>
                  <Plus size={24} aria-hidden="true" />
                </button>
              </div>
            </>
          )}
          {preview && !abandoned ? (
            <div className="finish__preview">
              <span>{confirmed ? `${client?.preferredName} sees` : `${client?.preferredName} will see`}</span>
              <p>{preview}</p>
            </div>
          ) : null}
          {confirmed || abandoned ? null : (
            <>
              <Button size="lg" fullWidth onClick={() => state.confirmBonus(appointment.id, minutes)}>
                Confirm {minutesLabel(minutes)}
              </Button>
              <p className="finish__resume">
                Finished by mistake?{' '}
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    state.resumeSession(appointment.id)
                    navigate(`/therapist/session/${appointment.id}`)
                  }}
                >
                  Resume the session
                </button>
              </p>
            </>
          )}
        </section>
      </div>

      <section className="card finish__measures" aria-labelledby="measures-title">
        <h2 id="measures-title" className="title-md">
          Quick measures, if you took any
        </h2>
        {points.map((point) => (
          <div key={point.area} className="finish__measure">
            <h3>{areaLabel(point.region, point.side)}, stiffness by touch</h3>
            <ScoreScale
              label={`${areaLabel(point.region, point.side)} stiffness, 0 to 10`}
              value={stiffness[point.area] ?? null}
              onChange={(value) => setStiffness((current) => ({ ...current, [point.area]: value }))}
              lowLabel="Supple"
              highLabel="Very stiff"
              tone="ease"
            />
          </div>
        ))}
        <fieldset className="finish__measure finish__rom">
          <legend>Range of motion</legend>
          <div className="finish__movement">
            <Select value={rom.movement} onChange={(event) => setRom((current) => ({ ...current, movement: event.target.value as RomMovement }))} aria-label="Movement">
              {(Object.keys(ROM_MOVEMENTS) as RomMovement[]).map((movement) => (
                <option key={movement} value={movement}>
                  {ROM_MOVEMENTS[movement].label}
                </option>
              ))}
            </Select>
            {rom.movement === 'trunk_flexion' ? null : (
              <Segmented label="Side measured" value={rom.side} onChange={(side) => setRom((current) => ({ ...current, side }))} options={[{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]} />
            )}
          </div>
          <div className="finish__degrees">
            <label>
              <Input className="input num" inputMode="numeric" value={rom.degrees} placeholder="0" aria-label="Degrees" onChange={(event) => setRom((current) => ({ ...current, degrees: event.target.value.replace(/[^\d]/g, '').slice(0, 3) }))} />
              <span aria-hidden="true">°</span>
            </label>
            {/* The same number under a thumb. Nothing is recorded until it is moved or typed. */}
            <input
              type="range"
              min={0}
              max={turn.typicalDegrees}
              value={rom.degrees === '' ? 0 : Math.min(turn.typicalDegrees, Number(rom.degrees))}
              aria-label="Slide to set the degrees"
              aria-valuetext={rom.degrees === '' ? 'Not measured' : `${rom.degrees} degrees`}
              onChange={(event) => setRom((current) => ({ ...current, degrees: event.target.value }))}
            />
            <p>
              {rom.degrees === '' ? 'Not measured yet. ' : ''}Typical range reaches <span className="num">{turn.typicalDegrees}°</span>
            </p>
          </div>
          <Segmented
            label="Measurement method"
            value={rom.method}
            onChange={(method) => setRom((current) => ({ ...current, method }))}
            options={(Object.keys(ROM_METHOD_LABEL) as RomMethod[]).map((method) => ({ value: method, label: ROM_METHOD_LABEL[method] }))}
          />
        </fieldset>
        <div className="finish__measure">
          <h3>Session note</h3>
          <Segmented
            label="Who the note is for"
            value={visibility}
            onChange={setVisibility}
            options={[
              { value: 'private', label: 'Private' },
              { value: 'report', label: 'For a report' },
            ]}
          />
          <Textarea value={note} rows={3} maxLength={1200} onChange={(event) => setNote(event.target.value)} aria-label="Session note" />
          <p>
            {visibility === 'private'
              ? 'Private notes stay inside the practice and never appear in a report.'
              : 'Notes for a report can be chosen and edited when you prepare one; nothing is shared without the client’s consent.'}
          </p>
        </div>
        <Button variant="secondary" size="lg" onClick={saveMeasures}>
          Save measures and note
        </Button>
        <p className="finish__saved" role="status">
          {saved.length ? `Saved: ${list.format(saved)}.` : ''}
        </p>
      </section>

      {confirmed ? (
        <Button size="lg" onClick={() => navigate('/therapist/today')}>
          Done
        </Button>
      ) : (
        <p className="finish__left">The visit is finished once its extra care is confirmed.</p>
      )}
    </div>
  )
}
