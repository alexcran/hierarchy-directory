'use client'
import { useState } from 'react'
import { Pencil } from 'lucide-react'

interface InlineEditRowProps {
  label: string
  value: string
  /** Fire-and-forget from this component's perspective — the parent owns the optimistic value update and any rollback/toast on failure. */
  onSave: (newValue: string) => void
  type?: 'text' | 'date' | 'url' | 'textarea'
  placeholder?: string
  /** Custom edit control (e.g. a combobox) in place of the default input/textarea. */
  renderEditor?: (draft: string, setDraft: (v: string) => void) => React.ReactNode
  /** Custom display formatting for the read-only value (e.g. a resolved name). */
  formatDisplay?: (value: string) => string
}

const inputClass = 'w-full px-3 py-2 text-sm font-body border border-border rounded-lg bg-white text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-burgundy/30 focus:border-burgundy transition-colors'

// CRM-style "label left, value right, pencil to edit inline" row. Saves are
// optimistic: clicking Save closes the row immediately and hands the new
// value to the parent, which is responsible for reverting + toasting on error.
export function InlineEditRow({ label, value, onSave, type = 'text', placeholder, renderEditor, formatDisplay }: InlineEditRowProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(value)

  function startEdit() {
    setDraft(value)
    setIsEditing(true)
  }

  function cancel() {
    setDraft(value)
    setIsEditing(false)
  }

  function save() {
    setIsEditing(false)
    onSave(draft)
  }

  const displayValue = value ? (formatDisplay ? formatDisplay(value) : value) : '—'

  return (
    <div className="flex items-start gap-4 py-2 border-b border-border last:border-b-0">
      <span className="text-xs font-body font-semibold text-text-secondary uppercase tracking-wide pt-1.5 flex-shrink-0 w-32">
        {label}
      </span>
      <div className="flex-1 min-w-0">
        {isEditing ? (
          <div className="space-y-2">
            {renderEditor ? (
              renderEditor(draft, setDraft)
            ) : type === 'textarea' ? (
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={3}
                placeholder={placeholder}
                className={`${inputClass} resize-none`}
              />
            ) : (
              <input
                type={type}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={placeholder}
                className={inputClass}
              />
            )}
            <div className="flex items-center gap-3">
              <button onClick={save} className="px-3 py-1 bg-burgundy text-white text-xs font-body font-semibold rounded-md hover:bg-burgundy/90">
                Save
              </button>
              <button onClick={cancel} className="text-xs font-body text-text-secondary hover:text-text-primary">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 group min-h-[2rem]">
            <span className="text-sm font-body text-text-primary truncate">{displayValue}</span>
            <button
              onClick={startEdit}
              className="flex-shrink-0 text-text-tertiary hover:text-burgundy opacity-0 group-hover:opacity-100 transition-opacity"
              aria-label={`Edit ${label}`}
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
