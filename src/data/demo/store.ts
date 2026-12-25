import { openDB } from 'idb'
import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import {
  areaKey,
  confirmBonusCredit,
  finishCorrectionProblem,
  finishSummary,
  leftRunning,
  painEntriesFromSelections,
  type AreaKey,
  type BodyFigure,
  type DoctorReport,
  type MeasuredMovement,
  type NoteVisibility,
  type ObservationSource,
  type PainSelection,
  type RomMeasurement,
  type SessionResponse,
} from '@/domain/care'
import { freezeReport } from '@/features/reports/inputs'
import { createDemoState, createDemoTherapists, DEMO_THERAPIST_IDS, refreshPassedBookings } from './fixtures'
import { mirrorKey, mirrorStorage, newerRecord } from './mirror'
import type { ConsentState, DemoAppointment, DemoReport, DemoState } from './model'

const DB_NAME = 'aura-synthetic-demo'
const STORE_NAME = 'demo-state'
/** The key keeps its first name, so a record saved by any earlier build is still found and carried over. */
export const DEMO_STORAGE_KEY = 'aura-demo-state-v2'
/** Raised when the demo story changes; `carryOver` says what an older record keeps. */
export const STATE_VERSION = 5

const dbPromise =
  typeof indexedDB === 'undefined'
    ? null
    : openDB(DB_NAME, 1, {
        upgrade(database) {
          if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME)
        },
      }).catch(() => null)

const memory = new Map<string, string>()
/** After a failed read this page writes to the mirror only, so the photographs in IndexedDB are not overwritten. */
let readFailed = false

const indexedDbStorage: StateStorage = {
  async getItem(name) {
    const db = dbPromise ? await dbPromise : null
    const read = async () => ((await db?.get(STORE_NAME, name)) as string | undefined) ?? null
    const indexed = db
      ? await read().catch(() => {
          readFailed = true
          return null
        })
      : (memory.get(name) ?? null)
    return newerRecord(indexed, mirrorStorage.read(name))
  },
  async setItem(name, value) {
    // Synchronous first, so a page closed right after an action keeps it.
    mirrorStorage.write(name, value)
    const db = dbPromise ? await dbPromise : null
    if (!db || readFailed) {
      memory.set(name, value)
      return
    }
    await db.put(STORE_NAME, value, name)
  },
  async removeItem(name) {
    mirrorStorage.remove(name)
    const db = dbPromise ? await dbPromise : null
    if (!db) {
      memory.delete(name)
      return
    }
    await db.delete(STORE_NAME, name)
  },
}

const createId = (prefix: string) =>
  `${prefix}-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`}`

const nowIso = () => new Date().toISOString()

export type NewAppointment = Omit<DemoAppointment, 'id'>

export type ReportDraft = Omit<DoctorReport, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'consent'>

type DemoActions = {
  hydrated: boolean
  setHydrated: (value: boolean) => void
  resetDemo: () => void
  /** Without a recorded `figure` the female body shows until someone chooses on the profile. */
  addClient: (input: { preferredName: string; figure?: BodyFigure; email: string; phone: string; therapistId?: string }) => string
  addAppointment: (appointment: NewAppointment) => string
  updateAppointment: (id: string, patch: Partial<DemoAppointment>) => void
  cancelAppointment: (id: string) => void
  logObservation: (input: {
    clientId: string
    source: ObservationSource
    selections: PainSelection[]
    observedAt?: string
    note?: string
    goalScore?: { goalId: string; score: number }
    appointmentId?: string
    recordedBy?: { role: 'client' | 'therapist'; id: string }
  }) => string
  completeArrival: (input: {
    appointmentId: string
    confirm: Array<{ observationId: string; area: AreaKey }>
    updates: PainSelection[]
    note?: string
  }) => void
  startSession: (appointmentId: string, startedAt?: string) => void
  /** Synthetic test clock: moves the recorded start earlier so time appears to pass. */
  advanceSessionClock: (appointmentId: string, minutes: number) => void
  finishSession: (appointmentId: string, finishedAt?: string) => void
  resumeSession: (appointmentId: string) => void
  /** Discards a started session's timer (a training run, a false start) and records who did it. */
  resetSession: (appointmentId: string, therapistId: string) => void
  /** Sets when a finished session really ended (a timer stopped late or left running) and records who did it. */
  correctSessionFinish: (appointmentId: string, finishedAt: string, therapistId: string) => void
  confirmBonus: (appointmentId: string, minutes: number) => void
  recordStiffness: (appointmentId: string, area: AreaKey, stiffness: number) => void
  recordRom: (input: MeasuredMovement & Pick<RomMeasurement, 'degrees' | 'method'> & { appointmentId: string }) => void
  recordFollowUp: (input: { appointmentId: string; response: SessionResponse; selections: PainSelection[]; note?: string }) => void
  addNote: (input: { clientId: string; therapistId: string; visibility: NoteVisibility; body: string; appointmentId?: string }) => string
  updateNote: (id: string, patch: { body?: string; visibility?: NoteVisibility }) => void
  deleteNote: (id: string) => void
  saveReport: (draft: ReportDraft, id?: string) => string
  requestReportConsent: (id: string) => void
  consentToReport: (id: string, clientId: string) => void
  withdrawReport: (id: string) => void
  setFigure: (clientId: string, figure: BodyFigure) => void
  updateConsent: (clientId: string, key: keyof ConsentState, value: boolean) => void
  addPhoto: (input: { clientId: string; view: 'front' | 'side' | 'back'; dataUrl: string }) => string
  removePhoto: (id: string) => void
}

export type DemoStore = DemoState & DemoActions

type Persisted = Partial<DemoState> & { version?: number; savedAt?: number }

/**
 * `savedAt` of the newest record this tab has written or loaded. Every write goes past it, so the
 * last write of a multi-step action always wins over the first, and a write after taking in
 * another tab's record wins over that record. It also goes past the shared mirror's record, so a
 * save in the same millisecond as another tab's is still the newer one.
 */
let latestSavedAt = 0
const nextSavedAt = () =>
  (latestSavedAt = Math.max(Date.now(), latestSavedAt + 1, mirrorStorage.savedAt(DEMO_STORAGE_KEY) + 1))

function loadRecord(persisted: unknown, current: DemoStore): DemoStore {
  latestSavedAt = Math.max(latestSavedAt, (persisted as Persisted | undefined)?.savedAt ?? 0)
  return mergePersistedDemoState(persisted, current)
}

/**
 * A record from an older build gets the new story and keeps what a person made on this device: the
 * activity log, and for every client who is still in the story their photographs and consent choices.
 */
function carryOver(saved: Persisted, current: DemoStore): DemoStore {
  const consentsOf = (clientId: string) => {
    const consents = saved.clients?.find((client) => client.id === clientId)?.consents
    // In older builds the choice about doctor's reports stood off for everyone and changed nothing, so it is no answer.
    return consents && { ...consents, handoff: true }
  }
  const known = new Set(current.clients.map((client) => client.id))
  return {
    ...current,
    auditEvents: saved.auditEvents ?? current.auditEvents,
    photos: (saved.photos ?? []).filter((photo) => known.has(photo.clientId)),
    clients: current.clients.map((client) => ({ ...client, consents: { ...client.consents, ...consentsOf(client.id) } })),
  }
}

export function mergePersistedDemoState(persisted: unknown, current: DemoStore): DemoStore {
  const state = (persisted ?? {}) as Persisted
  if (!Array.isArray(state.clients) || !Array.isArray(state.observations)) return current
  if (state.version !== STATE_VERSION) return carryOver(state, current)
  const identities = createDemoTherapists()
  const merged: DemoStore = {
    ...current,
    // A seeded booking whose time passed untouched takes today's slot; nothing else moves.
    ...refreshPassedBookings(state as DemoState, new Date()),
    // Identity and portraits always follow the current build; the record keeps the person's data.
    therapists: (state.therapists ?? identities).map((therapist) => {
      const fresh = identities.find((item) => item.id === therapist.id)
      return fresh ? { ...therapist, ...fresh, assignedClientIds: therapist.assignedClientIds } : therapist
    }),
  }
  return {
    ...merged,
    reports: merged.reports.map((report) =>
      report.status === 'awaiting_consent' || report.status === 'consented' ? frozen(merged, report) : report,
    ),
  }
}

/** A report sent to the client keeps the content it was sent with; one sent before copies were kept is frozen now. */
const frozen = (state: DemoState, report: DemoReport): DemoReport =>
  report.snapshot ? report : { ...report, snapshot: freezeReport(state, report) }

export const useDemoStore = create<DemoStore>()(
  persist(
    (set, get) => {
      const patchAppointment = (id: string, patch: (appointment: DemoAppointment) => DemoAppointment) =>
        set((state) => ({ appointments: state.appointments.map((item) => (item.id === id ? patch(item) : item)) }))
      const findAppointment = (id: string) => get().appointments.find((item) => item.id === id)

      return {
        ...createDemoState(),
        hydrated: false,
        // Only the first load saves; loading another tab's save again has nothing new to save.
        setHydrated: (hydrated) => (get().hydrated === hydrated ? undefined : set({ hydrated })),
        // The activity log is append-only: restoring the demo story does not erase it.
        resetDemo: () => set((state) => ({ ...createDemoState(), auditEvents: state.auditEvents })),

        addClient: (input) => {
          const id = createId('demo-client')
          const therapistId =
            get().therapists.find((therapist) => therapist.id === input.therapistId)?.id ?? DEMO_THERAPIST_IDS.amara
          set((state) => ({
            clients: [
              ...state.clients,
              {
                id,
                preferredName: input.preferredName,
                displayName: input.preferredName,
                dateOfBirth: '1990-01-01',
                figure: input.figure ?? 'female',
                username: input.preferredName.toLocaleLowerCase(),
                email: input.email || `${id}@aura-demo.invalid`,
                phone: input.phone || '+00 000 000 0000',
                synthetic: true,
                hasStory: false,
                intakeStatus: 'pending',
                active: true,
                assignedTherapistIds: [therapistId],
                consents: { healthData: false, photography: false, reminders: false, handoff: false, aiProcessing: false },
                createdAt: nowIso(),
              },
            ],
            therapists: state.therapists.map((therapist) =>
              therapist.id === therapistId
                ? { ...therapist, assignedClientIds: [...therapist.assignedClientIds, id] }
                : therapist,
            ),
          }))
          return id
        },

        addAppointment: (appointment) => {
          const id = createId('appointment')
          set((state) => ({
            appointments: [...state.appointments, { ...appointment, id, createdAt: nowIso() }],
            clients: state.clients.map((client) =>
              client.id === appointment.clientId && !client.assignedTherapistIds.includes(appointment.therapistId)
                ? { ...client, assignedTherapistIds: [...client.assignedTherapistIds, appointment.therapistId] }
                : client,
            ),
            therapists: state.therapists.map((therapist) =>
              therapist.id === appointment.therapistId && !therapist.assignedClientIds.includes(appointment.clientId)
                ? { ...therapist, assignedClientIds: [...therapist.assignedClientIds, appointment.clientId] }
                : therapist,
            ),
          }))
          return id
        },

        updateAppointment: (id, patch) => patchAppointment(id, (item) => ({ ...item, ...patch })),
        cancelAppointment: (id) => patchAppointment(id, (item) => ({ ...item, status: 'cancelled' })),

        logObservation: (input) => {
          const id = createId('obs')
          const recordedAt = nowIso()
          const entries = painEntriesFromSelections(input.selections)
          if (!entries.length) throw new RangeError('Choose at least one area before saving.')
          const note = input.note?.trim()
          set((state) => ({
            observations: [
              ...state.observations,
              {
                id,
                clientId: input.clientId,
                source: input.source,
                observedAt: input.observedAt ?? recordedAt,
                recordedAt,
                recordedBy: input.recordedBy ?? { role: 'client', id: input.clientId },
                entries,
                ...(input.appointmentId ? { appointmentId: input.appointmentId } : {}),
                ...(note ? { note } : {}),
                ...(input.goalScore ? { goalScores: [input.goalScore] } : {}),
              },
            ],
            goalScores: input.goalScore
              ? [
                  ...state.goalScores,
                  {
                    id: createId('goal-score'),
                    goalId: input.goalScore.goalId,
                    clientId: input.clientId,
                    recordedAt: input.observedAt ?? recordedAt,
                    score: input.goalScore.score,
                    source: input.source,
                    observationId: id,
                  },
                ]
              : state.goalScores,
          }))
          return id
        },

        completeArrival: ({ appointmentId, confirm, updates, note }) => {
          const appointment = findAppointment(appointmentId)
          if (!appointment) return
          const completedAt = nowIso()
          const text = note?.trim()
          // Re-running arrival replaces this visit's arrival record instead of adding a second one, so a score
          // confirmed from that record is carried into its replacement rather than left pointing at nothing.
          const previous = get().observations.find((item) => item.id === appointment.arrival?.observationId)
          const carried = confirm.flatMap((item) =>
            item.observationId === previous?.id
              ? previous.entries.filter((entry) => areaKey(entry.region, entry.side) === item.area)
              : [],
          )
          const selections = [...carried, ...updates]
          set((state) => ({
            observations: state.observations.filter((item) => item.id !== previous?.id),
            confirmations: state.confirmations.filter((item) => item.appointmentId !== appointmentId),
          }))
          const updatedAreas = new Set(
            painEntriesFromSelections(selections).map((entry) => areaKey(entry.region, entry.side)),
          )
          const observationId = selections.length
            ? get().logObservation({
                clientId: appointment.clientId,
                source: 'arrival',
                selections,
                appointmentId,
                ...(text ? { note: text } : {}),
              })
            : undefined
          set((state) => ({
            confirmations: [
              ...state.confirmations,
              ...confirm
                .filter((item) => !updatedAreas.has(item.area))
                .map((item) => ({
                  id: createId('confirm'),
                  clientId: appointment.clientId,
                  appointmentId,
                  observationId: item.observationId,
                  area: item.area,
                  confirmedAt: completedAt,
                })),
            ],
          }))
          // The note belongs to the arrival itself, so it is kept when every area was only confirmed.
          patchAppointment(appointmentId, (item) => ({
            ...item,
            arrival: { completedAt, ...(observationId ? { observationId } : {}), ...(text ? { note: text } : {}) },
          }))
        },

        startSession: (appointmentId, startedAt = nowIso()) =>
          patchAppointment(appointmentId, (item) =>
            item.session?.startedAt && !item.session.finishedAt ? item : { ...item, session: { startedAt } },
          ),

        advanceSessionClock: (appointmentId, minutes) =>
          patchAppointment(appointmentId, (item) =>
            item.session && !item.session.finishedAt
              ? {
                  ...item,
                  session: {
                    ...item.session,
                    startedAt: new Date(new Date(item.session.startedAt).getTime() - minutes * 60_000).toISOString(),
                  },
                }
              : item,
          ),

        finishSession: (appointmentId, finishedAt = nowIso()) =>
          patchAppointment(appointmentId, (item) =>
            item.session && !item.session.finishedAt
              ? {
                  ...item,
                  session: {
                    ...item.session,
                    finishedAt: finishedAt < item.session.startedAt ? item.session.startedAt : finishedAt,
                    summary: finishSummary(
                      item.session.startedAt,
                      finishedAt < item.session.startedAt ? item.session.startedAt : finishedAt,
                      item.durationMinutes,
                    ),
                  },
                }
              : item,
          ),

        resumeSession: (appointmentId) =>
          patchAppointment(appointmentId, (item) =>
            item.session && item.status !== 'completed' ? { ...item, session: { startedAt: item.session.startedAt } } : item,
          ),

        // Block bodies: persist's set returns its save promise, which callers (and React's act) must not be handed.
        resetSession: (appointmentId, therapistId) => {
          // One update: the timer never disappears without its line in the activity log.
          set((state) => {
            const appointment = state.appointments.find((item) => item.id === appointmentId)
            // Once extra care is confirmed the visit is on the client's record and can no longer be reset.
            if (!appointment?.session || appointment.status === 'completed') return state
            const { session, ...withoutSession } = appointment
            const at = nowIso()
            const until = session.finishedAt ?? at
            return {
              appointments: state.appointments.map((item) => (item.id === appointmentId ? withoutSession : item)),
              auditEvents: [
                ...state.auditEvents,
                {
                  id: createId('audit'),
                  at,
                  actorId: therapistId,
                  action: 'session.timer_reset',
                  appointmentId,
                  startedAt: session.startedAt,
                  elapsedMinutes: until < session.startedAt ? 0 : finishSummary(session.startedAt, until, appointment.durationMinutes).actualMinutes,
                },
              ],
            }
          })
        },

        correctSessionFinish: (appointmentId, finishedAt, therapistId) => {
          set((state) => {
            const appointment = state.appointments.find((item) => item.id === appointmentId)
            const session = appointment?.session
            // Once extra care is confirmed the time is on the client's record and stays as confirmed.
            if (!appointment || !session?.summary || appointment.status === 'completed') return state
            if (finishCorrectionProblem(session.startedAt, finishedAt, appointment.durationMinutes, Date.now())) return state
            const summary = finishSummary(session.startedAt, finishedAt, appointment.durationMinutes)
            return {
              appointments: state.appointments.map((item) =>
                item.id === appointmentId ? { ...item, session: { ...session, finishedAt, summary } } : item,
              ),
              auditEvents: [
                ...state.auditEvents,
                {
                  id: createId('audit'),
                  at: nowIso(),
                  actorId: therapistId,
                  action: 'session.finish_corrected',
                  appointmentId,
                  recordedMinutes: session.summary.actualMinutes,
                  correctedMinutes: summary.actualMinutes,
                },
              ],
            }
          })
        },

        confirmBonus: (appointmentId, minutes) => {
          const appointment = findAppointment(appointmentId)
          const summary = appointment?.session?.summary
          // A timer left running is corrected first; none of it is credited or shown to the client.
          if (!appointment || !summary || leftRunning(summary)) return
          set((state) => ({
            bonusCredits: confirmBonusCredit(state.bonusCredits, {
              appointmentId,
              clientId: appointment.clientId,
              therapistId: appointment.therapistId,
              minutes,
              bookedMinutes: summary.bookedMinutes,
              actualMinutes: summary.actualMinutes,
              visitDate: appointment.session?.startedAt ?? appointment.startsAt,
              confirmedAt: nowIso(),
            }),
          }))
          patchAppointment(appointmentId, (item) => ({ ...item, status: 'completed' }))
        },

        recordStiffness: (appointmentId, area, stiffness) => {
          const appointment = findAppointment(appointmentId)
          if (!appointment || !Number.isInteger(stiffness) || stiffness < 0 || stiffness > 10) return
          set((state) => ({
            stiffness: [
              ...state.stiffness.filter((item) => !(item.appointmentId === appointmentId && item.area === area)),
              {
                id: createId('stiffness'),
                clientId: appointment.clientId,
                appointmentId,
                therapistId: appointment.therapistId,
                recordedAt: nowIso(),
                area,
                stiffness,
              },
            ],
          }))
        },

        recordRom: (input) => {
          const appointment = findAppointment(input.appointmentId)
          if (!appointment || !Number.isFinite(input.degrees) || input.degrees < 0 || input.degrees > 200) return
          set((state) => ({
            rom: [
              ...state.rom.filter(
                (item) =>
                  !(item.appointmentId === input.appointmentId && item.movement === input.movement && item.side === input.side),
              ),
              {
                ...input,
                id: createId('rom'),
                clientId: appointment.clientId,
                therapistId: appointment.therapistId,
                recordedAt: nowIso(),
              },
            ],
          }))
        },

        recordFollowUp: ({ appointmentId, response, selections, note }) => {
          const appointment = findAppointment(appointmentId)
          if (!appointment) return
          if (get().followUps.some((item) => item.appointmentId === appointmentId)) return
          const text = note?.trim()
          const observationId = selections.length
            ? get().logObservation({
                clientId: appointment.clientId,
                source: 'follow_up',
                selections,
                appointmentId,
                ...(text ? { note: text } : {}),
              })
            : undefined
          set((state) => ({
            followUps: [
              ...state.followUps,
              {
                id: createId('follow'),
                clientId: appointment.clientId,
                appointmentId,
                respondedAt: nowIso(),
                response,
                ...(observationId ? { observationId } : {}),
                // Kept with the reply, so a note sent without a score is not lost.
                ...(text ? { note: text } : {}),
              },
            ],
          }))
        },

        addNote: (input) => {
          const id = createId('note')
          const body = input.body.trim()
          if (!body) throw new RangeError('A note needs some words.')
          const at = nowIso()
          set((state) => ({
            notes: [
              ...state.notes,
              {
                id,
                clientId: input.clientId,
                therapistId: input.therapistId,
                createdAt: at,
                updatedAt: at,
                visibility: input.visibility,
                body,
                ...(input.appointmentId ? { appointmentId: input.appointmentId } : {}),
              },
            ],
          }))
          return id
        },

        updateNote: (id, patch) =>
          set((state) => ({
            notes: state.notes.map((note) =>
              note.id === id
                ? {
                    ...note,
                    ...(patch.body !== undefined && patch.body.trim() ? { body: patch.body.trim() } : {}),
                    ...(patch.visibility ? { visibility: patch.visibility } : {}),
                    updatedAt: nowIso(),
                  }
                : note,
            ),
          })),

        deleteNote: (id) => set((state) => ({ notes: state.notes.filter((note) => note.id !== id) })),

        saveReport: (draft, id) => {
          const at = nowIso()
          const reportId = id ?? createId('report')
          // Callers may pass a saved report back in; its agreement and sent copy must not survive the edit.
          const { consent: _agreed, snapshot: _sent, ...fields }: ReportDraft & Pick<DemoReport, 'consent' | 'snapshot'> = draft
          set((state) => {
            const existing = state.reports.find((report) => report.id === reportId)
            const next: DemoReport = {
              ...fields,
              id: reportId,
              createdAt: existing?.createdAt ?? at,
              updatedAt: at,
              // Any edit after consent needs the client's agreement again, on content built afresh.
              status: 'draft',
            }
            return {
              reports: existing
                ? state.reports.map((report) => (report.id === reportId ? next : report))
                : [...state.reports, next],
            }
          })
          return reportId
        },

        requestReportConsent: (id) =>
          set((state) => ({
            reports: state.reports.map((report) =>
              // The client reviews, agrees to and exports exactly what is frozen here.
              report.id === id && report.status === 'draft'
                ? { ...report, status: 'awaiting_consent', snapshot: freezeReport(state, report) }
                : report,
            ),
          })),

        consentToReport: (id, clientId) =>
          set((state) => ({
            reports: state.reports.map((report) =>
              report.id === id && report.clientId === clientId && report.status === 'awaiting_consent'
                ? {
                    ...frozen(state, report),
                    status: 'consented',
                    consent: {
                      consentedAt: nowIso(),
                      recipient: report.recipient,
                      purpose: report.purpose,
                      includesPhotos: report.includePhotos,
                    },
                  }
                : report,
            ),
          })),

        withdrawReport: (id) =>
          set((state) => ({
            reports: state.reports.map((report) => {
              if (report.id !== id) return report
              const { consent: _withdrawn, ...rest } = report
              return { ...rest, status: 'withdrawn' }
            }),
          })),

        setFigure: (clientId, figure) =>
          set((state) => ({ clients: state.clients.map((client) => (client.id === clientId ? { ...client, figure } : client)) })),

        updateConsent: (clientId, key, value) =>
          set((state) => ({
            clients: state.clients.map((client) =>
              client.id === clientId ? { ...client, consents: { ...client.consents, [key]: value } } : client,
            ),
          })),

        addPhoto: ({ clientId, view, dataUrl }) => {
          const id = createId('photo')
          set((state) => ({ photos: [...state.photos, { id, clientId, view, dataUrl, capturedAt: nowIso() }] }))
          return id
        },

        removePhoto: (id) => set((state) => ({ photos: state.photos.filter((photo) => photo.id !== id) })),
      }
    },
    {
      name: DEMO_STORAGE_KEY,
      version: STATE_VERSION,
      // The record names its own version; `mergePersistedDemoState` decides what an older one keeps.
      migrate: (persisted) => persisted,
      storage: createJSONStorage(() => indexedDbStorage),
      partialize: (state): Persisted => ({
        version: STATE_VERSION,
        savedAt: nextSavedAt(),
        therapists: state.therapists,
        clients: state.clients,
        appointments: state.appointments,
        observations: state.observations,
        confirmations: state.confirmations,
        stiffness: state.stiffness,
        rom: state.rom,
        goals: state.goals,
        goalScores: state.goalScores,
        followUps: state.followUps,
        bonusCredits: state.bonusCredits,
        notes: state.notes,
        reports: state.reports,
        auditEvents: state.auditEvents,
        photos: state.photos,
      }),
      merge: loadRecord,
      // No state means loading threw. The app still opens, on whatever was loaded before that or on the fresh story.
      onRehydrateStorage: () => (state) => (state ?? useDemoStore.getState()).setHydrated(true),
    },
  ),
)

// Another tab saved. Loading writes through persist's own setter and saves nothing back, so tabs never echo.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === mirrorKey(DEMO_STORAGE_KEY)) void useDemoStore.persist.rehydrate()
  })
}
