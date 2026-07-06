'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, CheckCircle2, Database, ExternalLink, Image as ImageIcon, RotateCcw, Save, Search } from 'lucide-react'
import { SeePicker } from '@/components/admin/SeePicker'
import { ReligiousOrderCombobox, type ReligiousOrderOption } from '@/components/ui/ReligiousOrderCombobox'

type Kind = 'bishop' | 'diocese'
type Status = 'idle' | 'loading' | 'saving' | 'error'

type CountryOption = { id: string; name: string; isoCode: string }
type RiteOption = { id: string; name: string; type: string }
type Duplicate = { id: string; label: string; adminUrl: string }

type Assignment = {
  role: string
  positionLabel: string
  seeQid: string | null
  seeLabel: string | null
  matchedSeeId: string | null
  matchedSeeName: string | null
  startDate: string
  endDate: string
}

type Preview = {
  kind: Kind
  qid: string
  wikipediaUrl: string
  fields: Record<string, string>
  portraitUrl?: string
  coatOfArmsUrl?: string
  assignments?: Assignment[]
}

type Props = {
  countries: CountryOption[]
  rites: RiteOption[]
  religiousOrders: ReligiousOrderOption[]
  lookupError?: string
}

const inputCls = 'w-full px-3 py-2 text-sm font-body border border-border rounded-lg bg-white text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-burgundy/30 focus:border-burgundy transition-colors'
const labelCls = 'block text-xs font-body font-semibold text-text-secondary mb-1.5 uppercase tracking-wide'
const importedCls = 'bg-amber-50 border-amber-200'

export function QuickImportClient({ countries, rites, religiousOrders, lookupError = '' }: Props) {
  const router = useRouter()
  const [kind, setKind] = useState<Kind>('bishop')
  const [input, setInput] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [errorMsg, setErrorMsg] = useState('')
  const [duplicate, setDuplicate] = useState<Duplicate | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [importImage, setImportImage] = useState(true)

  async function loadPreview(force = false) {
    setStatus('loading')
    setErrorMsg('')
    setDuplicate(null)
    setPreview(null)
    try {
      const res = await fetch('/api/admin/import/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, kind, force }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'Import failed')
      if (body.duplicate && !body.preview) {
        setDuplicate(body.duplicate)
      } else {
        setDuplicate(body.duplicate ?? null)
        setPreview(body.preview)
        setImportImage(Boolean(body.preview?.portraitUrl || body.preview?.coatOfArmsUrl))
      }
      setStatus('idle')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed')
      setStatus('error')
    }
  }

  async function save() {
    if (!preview) return
    setStatus('saving')
    setErrorMsg('')
    try {
      const res = await fetch('/api/admin/import/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: preview.kind,
          qid: preview.qid,
          fields: preview.fields,
          assignments: preview.assignments ?? [],
          importImage,
          imageUrl: preview.portraitUrl || preview.coatOfArmsUrl || '',
        }),
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error ?? 'Save failed')
      router.push(body.redirectUrl)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Save failed')
      setStatus('error')
    }
  }

  function setField(key: string, value: string) {
    setPreview(prev => prev ? { ...prev, fields: { ...prev.fields, [key]: value } } : prev)
  }

  function setAssignment(index: number, patch: Partial<Assignment>) {
    setPreview(prev => {
      if (!prev?.assignments) return prev
      const assignments = [...prev.assignments]
      assignments[index] = { ...assignments[index], ...patch }
      return { ...prev, assignments }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-text-primary">Quick Import</h1>
          <p className="mt-1 text-sm font-body text-text-secondary">Add one bishop or diocese from Wikipedia/Wikidata.</p>
        </div>
      </div>

      {lookupError && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm font-body text-amber-800">
          Some lookup lists could not be loaded. You can still resolve an item, then refresh before saving if a required selector is empty.
        </div>
      )}

      <div className="bg-white border border-border rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center gap-2">
          <Search className="w-4 h-4 text-burgundy" />
          <h2 className="font-body text-sm font-semibold text-text-primary">Resolve Identifier</h2>
        </div>
        <div className="px-6 py-5 space-y-4">
          <div>
            <label className={labelCls}>Wikipedia or Wikidata link</label>
            <input
              value={input}
              onChange={event => setInput(event.target.value)}
              onKeyDown={event => event.key === 'Enter' && loadPreview()}
              placeholder="https://en.wikipedia.org/wiki/... or Q12345"
              className={inputCls}
            />
          </div>

          <div className="inline-flex rounded-lg border border-border bg-surface p-1">
            {(['bishop', 'diocese'] as const).map(option => (
              <button
                key={option}
                type="button"
                onClick={() => setKind(option)}
                className={`px-4 py-1.5 text-sm font-body rounded-md transition-colors ${
                  kind === option ? 'bg-white text-burgundy shadow-sm font-semibold' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {option === 'bishop' ? 'Bishop' : 'Diocese'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => loadPreview()}
              disabled={status === 'loading' || !input.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-burgundy text-white text-sm font-body font-semibold rounded-lg hover:bg-burgundy/90 transition-colors disabled:opacity-50"
            >
              <Database className="w-4 h-4" />
              {status === 'loading' ? 'Importing...' : 'Import'}
            </button>
            {status === 'error' && <span className="text-sm font-body text-red-600">{errorMsg}</span>}
          </div>
        </div>
      </div>

      {duplicate && (
        <div className="bg-white border border-amber-300 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-amber-200 flex items-center gap-2 bg-amber-50">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            <h2 className="font-body text-sm font-semibold text-text-primary">Existing Record Found</h2>
          </div>
          <div className="px-6 py-5 space-y-4">
            <p className="text-sm font-body text-text-secondary">
              {duplicate.label} already has this Wikidata ID. A duplicate will not be created.
            </p>
            <div className="flex items-center gap-3">
              <Link href={duplicate.adminUrl} className="inline-flex items-center gap-2 px-4 py-2 bg-burgundy text-white text-sm font-body font-semibold rounded-lg">
                <ExternalLink className="w-4 h-4" />
                View Existing Record
              </Link>
              <button type="button" onClick={() => loadPreview(true)} className="inline-flex items-center gap-2 px-4 py-2 border border-border rounded-lg text-sm font-body text-text-primary hover:bg-surface">
                <RotateCcw className="w-4 h-4" />
                Re-import and Merge
              </button>
            </div>
          </div>
        </div>
      )}

      {preview?.kind === 'bishop' && (
        <BishopReview
          preview={preview}
          religiousOrders={religiousOrders}
          importImage={importImage}
          setImportImage={setImportImage}
          setField={setField}
          setAssignment={setAssignment}
        />
      )}

      {preview?.kind === 'diocese' && (
        <DioceseReview
          preview={preview}
          countries={countries}
          rites={rites}
          importImage={importImage}
          setImportImage={setImportImage}
          setField={setField}
        />
      )}

      {preview && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={status === 'saving'}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-burgundy text-white text-sm font-body font-semibold rounded-lg hover:bg-burgundy/90 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {status === 'saving' ? 'Saving...' : 'Save to Database'}
          </button>
          <button type="button" onClick={() => { setPreview(null); setDuplicate(null) }} className="px-5 py-2.5 text-sm font-body font-medium border border-border rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface">
            Cancel
          </button>
          {status === 'error' && <span className="text-sm font-body text-red-600">{errorMsg}</span>}
        </div>
      )}
    </div>
  )
}

function ImportedInput({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; type?: string }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-1.5">
        <label className="text-xs font-body font-semibold text-text-secondary uppercase tracking-wide">{label}</label>
        {value && <span className="text-[10px] uppercase tracking-wide text-amber-700 bg-amber-100 border border-amber-200 px-1.5 py-0.5 rounded">Imported</span>}
      </div>
      <input type={type} value={value} onChange={event => onChange(event.target.value)} className={`${inputCls} ${value ? importedCls : ''}`} />
    </div>
  )
}

function BishopReview({
  preview,
  religiousOrders,
  importImage,
  setImportImage,
  setField,
  setAssignment,
}: {
  preview: Preview
  religiousOrders: ReligiousOrderOption[]
  importImage: boolean
  setImportImage: (value: boolean) => void
  setField: (key: string, value: string) => void
  setAssignment: (index: number, patch: Partial<Assignment>) => void
}) {
  return (
    <div className="space-y-6">
      <section className="bg-white border border-border rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-burgundy" />
          <h2 className="font-body text-sm font-semibold text-text-primary">Bishop Preview</h2>
        </div>
        <div className="px-6 py-5 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <ImportedInput label="First name" value={preview.fields.firstName ?? ''} onChange={value => setField('firstName', value)} />
            <ImportedInput label="Middle name" value={preview.fields.middleName ?? ''} onChange={value => setField('middleName', value)} />
            <ImportedInput label="Last name" value={preview.fields.lastName ?? ''} onChange={value => setField('lastName', value)} />
            <ImportedInput label="Suffix" value={preview.fields.suffix ?? ''} onChange={value => setField('suffix', value)} />
          </div>

          <div>
            <label className={labelCls}>Religious order</label>
            <ReligiousOrderCombobox
              value={preview.fields.religiousOrderId ?? ''}
              onChange={value => setField('religiousOrderId', value)}
              options={religiousOrders}
              placeholder={preview.fields.religiousOrderLabel ? `Imported: ${preview.fields.religiousOrderLabel}` : 'Search religious orders...'}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <ImportedInput label="Date of birth" type="date" value={preview.fields.dateOfBirth ?? ''} onChange={value => setField('dateOfBirth', value)} />
            <ImportedInput label="Date of death" type="date" value={preview.fields.dateOfDeath ?? ''} onChange={value => setField('dateOfDeath', value)} />
            <ImportedInput label="Place of birth" value={preview.fields.placeOfBirth ?? ''} onChange={value => setField('placeOfBirth', value)} />
            <ImportedInput label="Nationality" value={preview.fields.nationality ?? ''} onChange={value => setField('nationality', value)} />
            <ImportedInput label="Priest ordination date" type="date" value={preview.fields.priestOrdDate ?? ''} onChange={value => setField('priestOrdDate', value)} />
            <ImportedInput label="Episcopal consecration date" type="date" value={preview.fields.episcopalConsDate ?? ''} onChange={value => setField('episcopalConsDate', value)} />
          </div>

          <ImportedInput label="Education" value={preview.fields.education ?? ''} onChange={value => setField('education', value)} />
          <ImportedInput label="Catholic-Hierarchy.org ID" value={preview.fields.catholicHierarchyId ?? ''} onChange={value => setField('catholicHierarchyId', value)} />

          <MediaPreview label="Portrait" url={preview.portraitUrl ?? ''} importImage={importImage} setImportImage={setImportImage} />
        </div>
      </section>

      <section className="bg-white border border-border rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-border">
          <h2 className="font-body text-sm font-semibold text-text-primary">Assignments</h2>
        </div>
        <div className="divide-y divide-border">
          {(preview.assignments ?? []).length === 0 && (
            <p className="px-6 py-5 text-sm font-body text-text-tertiary">No assignments were found on Wikidata.</p>
          )}
          {(preview.assignments ?? []).map((assignment, index) => (
            <div key={`${assignment.positionLabel}-${index}`} className="px-6 py-5 space-y-3">
              <div className="grid grid-cols-4 gap-3">
                <ImportedInput label="Role" value={assignment.role} onChange={value => setAssignment(index, { role: value })} />
                <ImportedInput label="Start date" type="date" value={assignment.startDate} onChange={value => setAssignment(index, { startDate: value })} />
                <ImportedInput label="End date" type="date" value={assignment.endDate} onChange={value => setAssignment(index, { endDate: value })} />
                <div>
                  <label className={labelCls}>See</label>
                  <SeePicker
                    value={assignment.matchedSeeId ? { id: assignment.matchedSeeId, name: assignment.matchedSeeName ?? '' } : null}
                    onChange={value => setAssignment(index, { matchedSeeId: value?.id ?? null, matchedSeeName: value?.name ?? null })}
                    placeholder={assignment.seeLabel ?? 'Search for see...'}
                  />
                </div>
              </div>
              {!assignment.matchedSeeId && (
                <p className="text-xs font-body text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  See not found in database. This assignment will skip unless you match it manually.
                </p>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function DioceseReview({
  preview,
  countries,
  rites,
  importImage,
  setImportImage,
  setField,
}: {
  preview: Preview
  countries: CountryOption[]
  rites: RiteOption[]
  importImage: boolean
  setImportImage: (value: boolean) => void
  setField: (key: string, value: string) => void
}) {
  return (
    <section className="bg-white border border-border rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-border flex items-center gap-2">
        <CheckCircle2 className="w-4 h-4 text-burgundy" />
        <h2 className="font-body text-sm font-semibold text-text-primary">Diocese Preview</h2>
      </div>
      <div className="px-6 py-5 space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <ImportedInput label="Place name" value={preview.fields.name ?? ''} onChange={value => setField('name', value)} />
          <ImportedInput label="See type" value={preview.fields.seeType ?? ''} onChange={value => setField('seeType', value)} />
          <ImportedInput label="State / region" value={preview.fields.stateRegion ?? ''} onChange={value => setField('stateRegion', value)} />
          <ImportedInput label="Established date" type="date" value={preview.fields.dateErected ?? ''} onChange={value => setField('dateErected', value)} />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Country</label>
            <select value={preview.fields.countryId ?? ''} onChange={event => setField('countryId', event.target.value)} className={`${inputCls} ${preview.fields.countryId ? importedCls : ''}`}>
              <option value="">{preview.fields.countryLabel ? `Imported: ${preview.fields.countryLabel}` : 'No country'}</option>
              {countries.map(country => <option key={country.id} value={country.id}>{country.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Rite</label>
            <select value={preview.fields.riteId ?? ''} onChange={event => setField('riteId', event.target.value)} className={`${inputCls} ${preview.fields.riteId ? importedCls : ''}`}>
              <option value="">{preview.fields.riteLabel ? `Imported: ${preview.fields.riteLabel}` : 'Select rite'}</option>
              {rites.map(rite => <option key={rite.id} value={rite.id}>{rite.name}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>Metropolitan province</label>
          <SeePicker
            value={preview.fields.metropolitanSeeId ? { id: preview.fields.metropolitanSeeId, name: preview.fields.metropolitanSeeName ?? '' } : null}
            onChange={value => { setField('metropolitanSeeId', value?.id ?? ''); setField('metropolitanSeeName', value?.name ?? '') }}
            placeholder={preview.fields.metropolitanSeeName || 'Search for metropolitan see...'}
          />
        </div>

        <ImportedInput label="Website" value={preview.fields.website ?? ''} onChange={value => setField('website', value)} />
        <MediaPreview label="Coat of arms" url={preview.coatOfArmsUrl ?? ''} importImage={importImage} setImportImage={setImportImage} />
      </div>
    </section>
  )
}

function MediaPreview({ label, url, importImage, setImportImage }: { label: string; url: string; importImage: boolean; setImportImage: (value: boolean) => void }) {
  if (!url) {
    return (
      <div className="flex items-center gap-2 text-sm font-body text-text-tertiary">
        <ImageIcon className="w-4 h-4" />
        No {label.toLowerCase()} image was found.
      </div>
    )
  }

  return (
    <div className="flex items-start gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${url}?width=180`} alt={label} className="w-28 h-28 object-contain rounded-lg border border-border bg-surface" />
      <div className="space-y-3">
        <p className="text-sm font-body font-semibold text-text-primary">{label}</p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setImportImage(true)} className={`px-3 py-2 text-sm font-body rounded-lg border ${importImage ? 'bg-burgundy text-white border-burgundy' : 'border-border text-text-secondary hover:bg-surface'}`}>
            Import {label}
          </button>
          <button type="button" onClick={() => setImportImage(false)} className={`px-3 py-2 text-sm font-body rounded-lg border ${!importImage ? 'bg-surface text-text-primary border-border' : 'border-border text-text-secondary hover:bg-surface'}`}>
            Skip {label}
          </button>
        </div>
      </div>
    </div>
  )
}
