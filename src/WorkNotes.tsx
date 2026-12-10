import type { WorkNotes } from './types'
import { workNoteEntries, workNoteFields } from './workNotesFields'
import './WorkNotes.css'

export function WorkNotesFields({ notes, onChange, disabled }: { notes?: WorkNotes; onChange: (notes: WorkNotes) => void; disabled?: boolean }) {
  return <div className="work-notes-fields">
    {workNoteFields.map(({ key, label }) => <label key={key}>
      <span>{label}</span>
      <textarea aria-label={label} rows={2} disabled={disabled} value={notes?.[key] ?? ''} onChange={event => onChange({ ...notes, [key]: event.target.value })} />
    </label>)}
  </div>
}

export function WorkNotesView({ notes }: { notes?: WorkNotes }) {
  const entries = workNoteEntries(notes)
  if (!entries.length) return null
  return <dl className="work-notes-view">
    {entries.map(({ key, label, text }) => <div className={`work-note-${key}`} key={key}><dt>{label}</dt><dd>{text}</dd></div>)}
  </dl>
}
