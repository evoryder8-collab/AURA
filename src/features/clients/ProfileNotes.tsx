import { Lock, Pencil, Stethoscope } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge } from '@/components/design-system/Badge'
import { Button } from '@/components/design-system/Button'
import { Textarea } from '@/components/design-system/FormField'
import { Ranges } from '@/components/ui/Ranges'
import { Segmented } from '@/components/ui/Segmented'
import { getTherapist } from '@/data/demo/selectors'
import type { DemoStore } from '@/data/demo/store'
import type { NoteVisibility } from '@/domain/care'
import { fmtDate } from '@/lib/formatting/time'

export function ProfileNotes({
  clientId,
  state,
  therapistId,
}: {
  clientId: string
  state: DemoStore
  therapistId: string
}) {
  const [filter, setFilter] = useState<'all' | NoteVisibility>('all')
  const [draft, setDraft] = useState('')
  const [visibility, setVisibility] = useState<NoteVisibility>('private')
  const [editing, setEditing] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const notes = useMemo(
    () =>
      state.notes
        .filter(
          (note) => note.clientId === clientId && (filter === 'all' || note.visibility === filter),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.notes, clientId, filter],
  )

  return (
    <div className="profile__notes">
      <section className="card stack" aria-labelledby="new-note">
        <h2 id="new-note" className="title-md">
          New note
        </h2>
        <Segmented
          label="Who the note is for"
          value={visibility}
          onChange={setVisibility}
          options={[
            { value: 'private', label: 'Private' },
            { value: 'report', label: 'For a report' },
          ]}
        />
        <Textarea
          value={draft}
          rows={3}
          maxLength={1200}
          aria-label="Note"
          onChange={(event) => setDraft(event.target.value)}
        />
        <p className="field__hint">
          {visibility === 'private'
            ? 'Private notes stay inside the practice. They are never offered for a report.'
            : 'Written for a doctor. You can pick and edit it when preparing a report; the client sees it before agreeing to share.'}
        </p>
        <Button
          variant="secondary"
          disabled={!draft.trim()}
          onClick={() => {
            state.addNote({ clientId, therapistId, visibility, body: draft })
            setDraft('')
          }}
        >
          Save note
        </Button>
      </section>

      <Segmented
        label="Show notes"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All' },
          { value: 'private', label: 'Private' },
          { value: 'report', label: 'For reports' },
        ]}
      />
      <ul className="list profile__note-list">
        {notes.map((note) => {
          const author = getTherapist(state, note.therapistId)
          const mine = note.therapistId === therapistId
          return (
            <li key={note.id}>
              <div className="row row--between row--wrap">
                <span className="profile__note-by">
                  <strong>{mine ? 'You' : author?.preferredName}</strong> on {fmtDate(note.createdAt)}
                  {note.updatedAt !== note.createdAt ? ', edited' : ''}
                </span>
                {note.visibility === 'private' ? (
                  <Badge icon={<Lock size={14} aria-hidden="true" />}>Private, never shared</Badge>
                ) : (
                  <Badge tone="favourable" icon={<Stethoscope size={14} aria-hidden="true" />}>
                    For a doctor’s report
                  </Badge>
                )}
              </div>
              {editing === note.id ? (
                <div className="stack">
                  <Textarea
                    value={editText}
                    rows={3}
                    aria-label="Edit note"
                    onChange={(event) => setEditText(event.target.value)}
                  />
                  <div className="row">
                    <Button
                      size="sm"
                      onClick={() => {
                        state.updateNote(note.id, { body: editText })
                        setEditing(null)
                      }}
                    >
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="profile__note-body">
                  <Ranges text={note.body} />
                </p>
              )}
              {mine && editing !== note.id ? (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Pencil size={16} />}
                  onClick={() => {
                    setEditing(note.id)
                    setEditText(note.body)
                  }}
                >
                  Edit
                </Button>
              ) : null}
            </li>
          )
        })}
        {!notes.length ? <li className="muted">No notes yet.</li> : null}
      </ul>
    </div>
  )
}
