'use client'
import { useState } from 'react'
import { InlineEditRow } from '@/components/ui/InlineEditRow'
import { ReligiousOrderCombobox, type ReligiousOrderOption } from '@/components/ui/ReligiousOrderCombobox'
import { useToast } from '@/components/ui/Toast'

interface Props {
  personId: string
  formData: Record<string, string | null>
  religiousOrders: ReligiousOrderOption[]
  verificationStatus: string
  scope: string
  elevatedByPope: string | null
  onFieldSaved: (field: string, value: string) => void
  onMetaSaved: (field: 'verificationStatus' | 'scope', value: string) => void
}

interface FieldDef {
  key: string
  label: string
  type?: 'text' | 'date' | 'url'
  placeholder?: string
  renderEditor?: (draft: string, setDraft: (v: string) => void, religiousOrders: ReligiousOrderOption[]) => React.ReactNode
  formatDisplay?: (value: string, religiousOrders: ReligiousOrderOption[]) => string
}

const FIELDS: FieldDef[] = [
  { key: 'firstName', label: 'First name' },
  { key: 'middleName', label: 'Middle name' },
  { key: 'lastName', label: 'Last name' },
  { key: 'suffix', label: 'Suffix', placeholder: 'e.g. Jr.' },
  { key: 'dateOfBirth', label: 'Birth date', type: 'date' },
  { key: 'placeOfBirth', label: 'Place of birth', placeholder: 'City, State' },
  { key: 'dateOfDeath', label: 'Date of death', type: 'date' },
  {
    key: 'religiousOrderId',
    label: 'Religious order',
    formatDisplay: (v, orders) => orders.find((o) => o.id === v)?.fullName ?? v,
    renderEditor: (draft, setDraft, orders) => (
      <ReligiousOrderCombobox value={draft} onChange={setDraft} options={orders} placeholder="Search by name or abbreviation…" />
    ),
  },
  { key: 'motto', label: 'Episcopal motto', placeholder: 'e.g. "Peace Be With You"' },
  { key: 'styleOfAddress', label: 'Style of address', placeholder: 'e.g. His Eminence' },
  { key: 'catholicHierarchyId', label: 'Catholic-Hierarchy ID' },
  { key: 'wikidataId', label: 'Wikidata ID' },
  { key: 'wikipediaUrl', label: 'Wikipedia URL', type: 'url' },
]

/** Read-only: derived from the first episcopal assignment, so it's corrected by fixing that assignment. */
export function ElevatedByPopeRow({ pope }: { pope: string | null }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-border">
      <span className="font-body text-xs text-text-tertiary pt-0.5">Appointed bishop by</span>
      <span className="text-right">
        <span className="block font-body text-sm text-text-primary">{pope ? `Pope ${pope}` : '—'}</span>
        <span className="block font-body text-[11px] text-text-tertiary">From his first episcopal assignment</span>
      </span>
    </div>
  )
}

async function patchField(personId: string, field: string, value: string) {
  const res = await fetch(`/api/admin/bishops/${personId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ [field]: value }),
  })
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Save failed')
}

// Compact per-field inline-edit Identity section for the CRM panel. Fields
// with a value show first; empty ones hide behind "+ Show empty fields" so
// the section doesn't waste space on a mostly-blank record.
export function PanelIdentitySection({ personId, formData, religiousOrders, verificationStatus, scope, elevatedByPope, onFieldSaved, onMetaSaved }: Props) {
  const { showToast } = useToast()
  const [showEmpty, setShowEmpty] = useState(false)

  function field(key: string) {
    return formData[key] ?? ''
  }

  async function save(key: string, value: string) {
    const previous = field(key)
    onFieldSaved(key, value) // optimistic
    try {
      await patchField(personId, key, value)
    } catch (err) {
      onFieldSaved(key, previous) // rollback
      showToast(err instanceof Error ? err.message : 'Save failed', 'error')
    }
  }

  async function saveMeta(metaField: 'verificationStatus' | 'scope', value: string) {
    const previous = metaField === 'verificationStatus' ? verificationStatus : scope
    onMetaSaved(metaField, value) // optimistic
    try {
      await patchField(personId, metaField, value)
    } catch (err) {
      onMetaSaved(metaField, previous) // rollback
      showToast(err instanceof Error ? err.message : 'Save failed', 'error')
    }
  }

  const populated = FIELDS.filter((f) => field(f.key))
  const empty = FIELDS.filter((f) => !field(f.key))

  return (
    <div>
      <div className="flex items-center gap-3 pb-3 mb-1 border-b border-border">
        <div className="flex-1">
          <label className="block text-[10px] font-body font-semibold text-text-secondary mb-1 uppercase tracking-wide">Verification</label>
          <select
            value={verificationStatus}
            onChange={(e) => saveMeta('verificationStatus', e.target.value)}
            className="w-full px-2 py-1.5 text-xs font-body border border-border rounded-md bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-burgundy/30 focus:border-burgundy transition-colors"
          >
            <option value="UNVERIFIED">Unverified</option>
            <option value="PARTIALLY_VERIFIED">Partially Verified</option>
            <option value="VERIFIED">Verified</option>
          </select>
        </div>
        <div className="flex-1">
          <label className="block text-[10px] font-body font-semibold text-text-secondary mb-1 uppercase tracking-wide">Scope</label>
          <select
            value={scope}
            onChange={(e) => saveMeta('scope', e.target.value)}
            className="w-full px-2 py-1.5 text-xs font-body border border-border rounded-md bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-burgundy/30 focus:border-burgundy transition-colors"
          >
            <option value="COVERED">Covered</option>
            <option value="REFERENCE">Reference</option>
          </select>
        </div>
      </div>

      <ElevatedByPopeRow pope={elevatedByPope} />

      {populated.map((f) => (
        <InlineEditRow
          key={f.key}
          label={f.label}
          value={field(f.key)}
          type={f.type}
          placeholder={f.placeholder}
          onSave={(v) => save(f.key, v)}
          formatDisplay={f.formatDisplay ? (v) => f.formatDisplay!(v, religiousOrders) : undefined}
          renderEditor={f.renderEditor ? (draft, setDraft) => f.renderEditor!(draft, setDraft, religiousOrders) : undefined}
        />
      ))}

      {empty.length > 0 && (
        showEmpty ? (
          empty.map((f) => (
            <InlineEditRow
              key={f.key}
              label={f.label}
              value={field(f.key)}
              type={f.type}
              placeholder={f.placeholder}
              onSave={(v) => save(f.key, v)}
              formatDisplay={f.formatDisplay ? (v) => f.formatDisplay!(v, religiousOrders) : undefined}
              renderEditor={f.renderEditor ? (draft, setDraft) => f.renderEditor!(draft, setDraft, religiousOrders) : undefined}
            />
          ))
        ) : (
          <button
            onClick={() => setShowEmpty(true)}
            className="text-xs font-body text-text-tertiary hover:text-burgundy hover:underline pt-2"
          >
            + Show empty fields ({empty.map((f) => f.label.toLowerCase()).join(', ')})
          </button>
        )
      )}
    </div>
  )
}
