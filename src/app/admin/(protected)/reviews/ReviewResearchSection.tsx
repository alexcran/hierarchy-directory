'use client'
import { useState } from 'react'
import { END_REASONS, type ReviewFix, type ReviewResearch } from '@/lib/research/types'

interface Props {
  reviewId: string
  research: ReviewResearch | null
  fix: ReviewFix | null
  onFixChange: (fix: ReviewFix) => void
  onResearched: (research: ReviewResearch) => void
  /** False once the review is decided — research and fix are then read-only */
  editable: boolean
}

const CONFIDENCE_BADGE: Record<string, string> = {
  HIGH: 'bg-green-50 text-green-700',
  MEDIUM: 'bg-amber-50 text-amber-700',
  LOW: 'bg-red-50 text-red-700',
}

const SOURCE_LABEL: Record<string, string> = {
  'catholic-hierarchy': 'Catholic-Hierarchy',
  wikidata: 'Wikidata',
}

const EMERITUS_ROLES = ['bishop_emeritus', 'archbishop_emeritus', 'auxiliary_emeritus', 'coadjutor_emeritus']

const label = 'font-body text-xs font-semibold text-text-secondary uppercase tracking-wide'
const input = 'px-2 py-1 text-sm font-body border border-border rounded-md bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-burgundy/30 focus:border-burgundy disabled:bg-surface disabled:text-text-tertiary'
const pretty = (s: string) => s.replace(/_/g, ' ')
const DATE_FIELD_LABEL: Record<string, string> = { endDate: 'End date', startDate: 'Appointed', installedDate: 'Installed' }

export function ReviewResearchSection({ reviewId, research, fix, onFixChange, onResearched, editable }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showSources, setShowSources] = useState(false)

  async function runResearch() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/reviews/${reviewId}/research`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Research failed')
      onResearched(data.research as ReviewResearch)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Research failed')
    } finally {
      setBusy(false)
    }
  }

  function setUpdate(i: number, patch: Partial<ReviewFix['updates'][number]>) {
    if (!fix) return
    onFixChange({ ...fix, updates: fix.updates.map((u, idx) => (idx === i ? { ...u, ...patch } : u)) })
  }
  function setCreate(i: number, patch: Partial<ReviewFix['creates'][number]>) {
    if (!fix) return
    onFixChange({ ...fix, creates: fix.creates.map((c, idx) => (idx === i ? { ...c, ...patch } : c)) })
  }

  if (!research) {
    return (
      <div className="border border-dashed border-border rounded-lg p-4">
        <p className="font-body text-sm text-text-secondary mb-3">
          Look this bishop up on Catholic-Hierarchy and Wikidata and propose a fix.
        </p>
        {editable && (
          <button
            onClick={runResearch}
            disabled={busy}
            className="px-3 py-1.5 text-sm font-body font-semibold rounded-lg border border-burgundy text-burgundy hover:bg-burgundy/5 disabled:opacity-50 transition-colors"
          >
            {busy ? 'Checking sources…' : 'Research this'}
          </button>
        )}
        {error && <p className="font-body text-sm text-red-600 mt-2">{error}</p>}
      </div>
    )
  }

  // Group field updates under the assignment they change.
  const groups = new Map<string, number[]>()
  fix?.updates.forEach((u, i) => groups.set(u.label, [...(groups.get(u.label) ?? []), i]))
  const locked = !editable || !!research.appliedAt

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between gap-3 mb-2">
          <p className={label}>Research</p>
          <div className="flex items-center gap-3">
            <span className={`text-xs font-body font-semibold px-2 py-0.5 rounded-md ${CONFIDENCE_BADGE[research.confidence]}`}>{research.confidence}</span>
            {editable && !research.appliedAt && (
              <button onClick={runResearch} disabled={busy} className="text-xs font-body text-text-tertiary hover:text-text-primary disabled:opacity-50">
                {busy ? 'Checking…' : 'Re-run'}
              </button>
            )}
          </div>
        </div>
        <p className="font-body text-sm text-text-primary">{research.summary}</p>
        {error && <p className="font-body text-sm text-red-600 mt-2">{error}</p>}
      </div>

      {fix && (
        <div className="border border-border rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 bg-surface border-b border-border flex items-center justify-between">
            <span className="font-body text-xs font-semibold text-text-secondary">
              {research.appliedAt ? `Fix applied ${new Date(research.appliedAt).toLocaleDateString()}` : 'Proposed fix — edit anything before approving'}
            </span>
          </div>
          <div className="divide-y divide-border">
            {Array.from(groups.entries()).map(([groupLabel, indexes]) => (
              <div key={groupLabel} className="px-4 py-3 space-y-2">
                <p className="font-body text-sm font-semibold text-text-primary">{groupLabel}</p>
                {indexes.map((i) => {
                  const u = fix.updates[i]
                  return (
                    <label key={i} className="flex items-center gap-3 font-body text-sm text-text-primary">
                      <input type="checkbox" checked={u.include} disabled={locked} onChange={(e) => setUpdate(i, { include: e.target.checked })} />
                      {u.field === 'isCurrent' && <span>Mark as no longer current</span>}
                      {(u.field === 'endDate' || u.field === 'startDate' || u.field === 'installedDate') && (
                        <>
                          <span className="w-24">{DATE_FIELD_LABEL[u.field]}</span>
                          <input type="date" value={u.to} disabled={locked || !u.include} onChange={(e) => setUpdate(i, { to: e.target.value })} className={input} />
                          {u.from && <span className="text-xs text-text-tertiary">was {u.from}</span>}
                        </>
                      )}
                      {u.field === 'titularSee' && (
                        <>
                          <span className="w-24">Titular see</span>
                          <input type="text" value={u.to} disabled={locked || !u.include} onChange={(e) => setUpdate(i, { to: e.target.value })} className={input} />
                        </>
                      )}
                      {u.field === 'titularArchbishop' && <span>Titular Archbishop (personal rank)</span>}
                      {u.field === 'endReason' && (
                        <>
                          <span className="w-24">End reason</span>
                          <select value={u.to} disabled={locked || !u.include} onChange={(e) => setUpdate(i, { to: e.target.value })} className={input}>
                            {Array.from(new Set([u.to, ...END_REASONS])).map((r) => <option key={r} value={r}>{pretty(r)}</option>)}
                          </select>
                          {u.from && <span className="text-xs text-text-tertiary">was {pretty(u.from)}</span>}
                        </>
                      )}
                    </label>
                  )
                })}
              </div>
            ))}
            {fix.creates.map((c, i) => {
              const emeritus = c.role.endsWith('_emeritus')
              const off = locked || !c.include
              return (
                <div key={i} className="px-4 py-3 space-y-2">
                  <label className="flex items-start gap-3 font-body text-sm font-semibold text-text-primary">
                    <input type="checkbox" className="mt-1" checked={c.include} disabled={locked} onChange={(e) => setCreate(i, { include: e.target.checked })} />
                    <span>
                      {emeritus ? `Add emeritus assignment · ${c.seeName}` : `Add ${c.label}`}
                      {c.newSee && (
                        <span className="block font-normal text-xs text-text-tertiary">
                          Creates reference record “{c.newSee.name}” ({pretty(c.newSee.seeType).toLowerCase()}) — not listed as a diocese on the site
                        </span>
                      )}
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-3 pl-7 font-body text-sm text-text-primary">
                    {emeritus && (
                      <select value={c.role} disabled={off} onChange={(e) => setCreate(i, { role: e.target.value })} className={input}>
                        {Array.from(new Set([c.role, ...EMERITUS_ROLES])).map((r) => <option key={r} value={r}>{pretty(r)}</option>)}
                      </select>
                    )}
                    <span>from</span>
                    <input type="date" value={c.startDate} disabled={off} onChange={(e) => setCreate(i, { startDate: e.target.value })} className={input} />
                    {!emeritus && (
                      <>
                        <span>to</span>
                        <input type="date" value={c.endDate ?? ''} disabled={off} onChange={(e) => setCreate(i, { endDate: e.target.value || null, isCurrent: !e.target.value })} className={input} />
                        {!c.endDate && <span className="text-xs text-text-tertiary">current</span>}
                      </>
                    )}
                  </div>
                  {!emeritus && c.endDate && (
                    <div className="flex flex-wrap items-center gap-3 pl-7 font-body text-sm text-text-primary">
                      <span>Ended</span>
                      <select value={c.endReason ?? ''} disabled={off} onChange={(e) => setCreate(i, { endReason: e.target.value || null })} className={input}>
                        <option value="">—</option>
                        {Array.from(new Set([...(c.endReason ? [c.endReason] : []), ...END_REASONS])).map((r) => <option key={r} value={r}>{pretty(r)}</option>)}
                      </select>
                    </div>
                  )}
                  {!emeritus && c.titularSee !== undefined && c.titularSee !== null && (
                    <div className="flex flex-wrap items-center gap-3 pl-7 font-body text-sm text-text-primary">
                      <span>Titular see</span>
                      <input type="text" value={c.titularSee} disabled={off} onChange={(e) => setCreate(i, { titularSee: e.target.value })} className={input} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div>
        <button onClick={() => setShowSources((s) => !s)} className="font-body text-xs text-text-tertiary hover:text-text-primary">
          {showSources ? '▾' : '▸'} What the sources say
        </button>
        {showSources && (
          <div className="mt-2 space-y-3">
            {research.evidence.map((ev) => (
              <div key={ev.source}>
                <a href={ev.url} target="_blank" rel="noopener noreferrer" className="font-body text-xs font-semibold text-burgundy hover:underline">
                  {SOURCE_LABEL[ev.source] ?? ev.source} ↗
                </a>
                {ev.error ? (
                  <p className="font-body text-xs text-red-600 mt-1">{ev.error}</p>
                ) : ev.lines.length === 0 ? (
                  <p className="font-body text-xs text-text-tertiary mt-1">Nothing relevant found.</p>
                ) : (
                  <ul className="mt-1 max-h-48 overflow-y-auto space-y-0.5">
                    {ev.lines.map((line, i) => <li key={i} className="font-body text-xs text-text-secondary">{line}</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
