import { ArrowLeft, Check, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Button } from '@/components/design-system/Button'
import { Input, Select, Textarea } from '@/components/design-system/FormField'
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
import { getAppointment, getClient, getTherapist, sessionPointsFor } from '@/data/demo/selectors'
import { useDemoStore } from '@/data/demo/store'
import { useAuth } from '@/features/auth/auth-context'
import { bonusSentence, latestBonusCredit } from '@/features/client-home/bonusSentence'
import { addDays, clockTime, zonedParts, zonedTimeToUtc } from '@/features/visits/slots'
import { fmtDay, fmtTime, minutesLabel, PRACTICE_TIME_ZONE, spanLabel } from '@/lib/formatting/time'
import { canRunSession } from './sessionAccess'
import './session.css'
import './finish.css'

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

  const points = sessionPointsFor(state, appointment)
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

  return (
    <div className="page finish">
      <Link to="/therapist/today" className="back-link">
        <ArrowLeft size={18} aria-hidden="true" /> Today
      </Link>
      <header>
        <p className="eyebrow">
          {client?.displayName} ·{' '}
          {abandoned
            ? `started ${fmtDay(appointment.session?.startedAt ?? appointment.startsAt)} at ${fmtTime(appointment.session?.startedAt ?? appointment.startsAt)}`
            : `${fmtTime(appointment.session?.startedAt ?? appointment.startsAt)}–${fmtTime(appointment.session?.finishedAt ?? Date.now())}`}
        </p>
        <h1 className="title-lg">Session time</h1>
      </header>

      <section className="finish__times" aria-label="Session time">
        <div>
          <span className="eyebrow">Booked</span>
          <strong className="num">{summary.bookedMinutes}</strong>
          <span>minutes</span>
        </div>
        {abandoned ? (
          // Not session time: shown as how long the timer ran, with no extra minutes until it is corrected.
          <>
            <div>
              <span className="eyebrow">Timer ran</span>
              <strong className="num">{spanLabel(summary.actualMinutes).split(/\s/)[0]}</strong>
              <span>{spanLabel(summary.actualMinutes).split(/\s/)[1]}</span>
            </div>
            <div className="is-extra">
              <span className="eyebrow">Extra</span>
              <strong className="num" aria-label="not set">
                –
              </strong>
              <span>set the end time</span>
            </div>
          </>
        ) : (
          <>
            <div>
              <span className="eyebrow">Actual</span>
              <strong className="num">{summary.actualMinutes}</strong>
              <span>minutes</span>
            </div>
            <div className="is-extra">
              <span className="eyebrow">Extra</span>
              <strong className="num">{summary.extraMinutes}</strong>
              <span>minutes</span>
            </div>
          </>
        )}
      </section>

      {confirmed ? null : abandoned ? (
        <section className="card card--concern finish__correct" aria-labelledby="correct-title">
          <h2 id="correct-title" className="title-md">
            This timer was left running
          </h2>
          <p>
            It ran for {spanLabel(summary.actualMinutes)} and was stopped on {fmtDay(session?.finishedAt ?? Date.now())} at{' '}
            {fmtTime(session?.finishedAt ?? Date.now())}. Set when the session really ended. {client?.preferredName} sees no session time
            or extra care from this visit until you do, and the correction is recorded in the activity log.
          </p>
          {endForm}
        </section>
      ) : (
        <details className="finish__correct">
          <summary>Stopped the timer late? Correct the end time</summary>
          <p className="small muted">The corrected time replaces the timer’s, and the correction is recorded in the activity log.</p>
          {endForm}
        </details>
      )}
      <p role="status" className="finish__saved">
        {endSaved}
      </p>

      <section className="finish__bonus card card--gold" aria-labelledby="bonus-title">
        <h2 id="bonus-title" className="title-md">
          Bonus Care minutes
        </h2>
        {confirmed ? (
          <p className="finish__confirmed" role="status">
            <Check size={18} aria-hidden="true" /> {minutesLabel(confirmed.minutes)} confirmed for {client?.preferredName}. This visit counts once.
          </p>
        ) : abandoned ? (
          <p className="muted">Set when the session really ended, above, before confirming extra care.</p>
        ) : (
          <>
            <p className="muted">Confirm the extra time you gave, or adjust it.</p>
            <div className="finish__stepper">
              <button type="button" className="icon-button" aria-label="One minute less" onClick={() => setMinutes(Math.max(0, minutes - 1))}>
                <Minus size={20} aria-hidden="true" />
              </button>
              <label>
                <span className="visually-hidden">Bonus Care minutes</span>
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
                <Plus size={20} aria-hidden="true" />
              </button>
            </div>
            <Button size="lg" fullWidth onClick={() => state.confirmBonus(appointment.id, minutes)}>
              Confirm {minutesLabel(minutes)}
            </Button>
            <Button variant="ghost" fullWidth onClick={() => {
                state.resumeSession(appointment.id)
                navigate(`/therapist/session/${appointment.id}`)
              }}>
              Finished by mistake? Resume the session
            </Button>
          </>
        )}
        {preview && !abandoned ? (
          <div className="finish__preview">
            <span className="eyebrow">{confirmed ? `${client?.preferredName} sees` : `${client?.preferredName} will see`}</span>
            <p>{preview}</p>
          </div>
        ) : null}
      </section>

      <section className="card finish__measures" aria-labelledby="measures-title">
        <h2 id="measures-title" className="title-md">
          Quick measures <span className="muted small">optional</span>
        </h2>
        {points.map((point) => (
          <div key={point.area} className="field">
            <span className="field__label">{areaLabel(point.region, point.side)} — stiffness by palpation</span>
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
        <fieldset className="finish__rom">
          <legend className="field__label">Range of motion</legend>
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
          <label className="finish__degrees">
            <Input inputMode="numeric" value={rom.degrees} placeholder="e.g. 55" aria-label="Degrees" onChange={(event) => setRom((current) => ({ ...current, degrees: event.target.value.replace(/[^\d]/g, '').slice(0, 3) }))} />
            <span aria-hidden="true">°</span>
          </label>
          <Select value={rom.method} onChange={(event) => setRom((current) => ({ ...current, method: event.target.value as RomMethod }))} aria-label="Measurement method">
            {(Object.keys(ROM_METHOD_LABEL) as RomMethod[]).map((method) => (
              <option key={method} value={method}>
                {ROM_METHOD_LABEL[method]}
              </option>
            ))}
          </Select>
        </fieldset>
        <div className="field">
          <span className="field__label">Session note</span>
          <Segmented
            label="Who the note is for"
            value={visibility}
            onChange={setVisibility}
            options={[
              { value: 'private', label: 'Private working note' },
              { value: 'report', label: 'For a doctor’s report' },
            ]}
          />
          <Textarea value={note} rows={3} maxLength={1200} onChange={(event) => setNote(event.target.value)} aria-label="Session note" />
          <span className="field__hint">
            {visibility === 'private'
              ? 'Private notes stay inside the practice and never appear in a report.'
              : 'Notes for a report can be chosen and edited when you prepare one; nothing is shared without the client’s consent.'}
          </span>
        </div>
        <Button variant="secondary" onClick={saveMeasures}>
          Save measures and note
        </Button>
        {saved.length ? (
          <p className="finish__saved" role="status">
            Saved: {saved.join(' · ')}
          </p>
        ) : null}
      </section>

      <Button size="lg" variant={confirmed ? 'primary' : 'ghost'} onClick={() => navigate('/therapist/today')} disabled={!confirmed}>
        {confirmed ? 'Done' : 'Confirm Bonus Care minutes to finish'}
      </Button>
    </div>
  )
}
