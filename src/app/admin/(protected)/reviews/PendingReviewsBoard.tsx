'use client'
import { useEffect, useState } from 'react'
import { CrmListPanelLayout } from '@/components/admin/CrmListPanelLayout'
import { useSelectedParam } from '@/hooks/useSelectedParam'
import { ReviewDetailPanel } from './ReviewDetailPanel'
import type { ReviewRow, ReviewsListResponse } from './types'
import { getResearch } from '@/lib/research/types'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'

const STATUS_OPTIONS = ['PENDING', 'APPROVED', 'REJECTED', 'DEFERRED', 'ALL'] as const
const TYPE_OPTIONS = ['FIELD_DISCREPANCY', 'MISSING_DATA', 'RELATIONSHIP_DISCREPANCY', 'SUGGESTED_NEW_ENTITY', 'DATA_INTEGRITY'] as const
const CONFIDENCE_OPTIONS = ['HIGH', 'MEDIUM', 'LOW'] as const

const TYPE_LABELS: Record<string, string> = {
  FIELD_DISCREPANCY: 'Field Discrepancy',
  MISSING_DATA: 'Missing Data',
  RELATIONSHIP_DISCREPANCY: 'Relationship',
  SUGGESTED_NEW_ENTITY: 'New Entity',
  DATA_INTEGRITY: 'Integrity',
}

const CONFIDENCE_DOT: Record<string, string> = {
  HIGH: 'bg-green-600',
  MEDIUM: 'bg-amber-600',
  LOW: 'bg-red-600',
}

const ENTITY_BADGE: Record<string, string> = {
  PERSON: 'bg-blue-50 text-blue-700',
  SEE: 'bg-burgundy/10 text-burgundy',
  ASSIGNMENT: 'bg-surface text-text-secondary',
}

const selectClass = 'px-3 py-1.5 text-sm font-body border border-border rounded-lg bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-burgundy/30 focus:border-burgundy transition-colors'

function summarize(review: ReviewRow): string {
  if (review.reviewType === 'SUGGESTED_NEW_ENTITY') {
    const data = review.suggestedData as { name?: string } | null
    return `New ${review.entityType.toLowerCase()}: ${data?.name ?? 'unnamed'}`
  }
  const research = getResearch(review.suggestedData)
  if (research) {
    const text = `${research.fix ? 'Fix ready' : 'Researched'}: ${research.summary}`
    return text.length > 120 ? `${text.slice(0, 120)}…` : text
  }
  if (review.field) {
    return `${review.field}: ${review.currentValue ?? '—'} → ${review.suggestedValue ?? '—'}`
  }
  return review.agentNotes.length > 100 ? `${review.agentNotes.slice(0, 100)}…` : review.agentNotes
}

export function PendingReviewsBoard() {
  const { selected, setSelected } = useSelectedParam()
  const [status, setStatus] = useState<string>('PENDING')
  const [reviewType, setReviewType] = useState('')
  const [confidence, setConfidence] = useState('')
  const [source, setSource] = useState('')
  const [reviews, setReviews] = useState<ReviewRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [confirmBulk, setConfirmBulk] = useState(false)
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null)
  const { showToast } = useToast()

  useEffect(() => {
    const params = new URLSearchParams()
    params.set('status', status)
    if (reviewType) params.set('reviewType', reviewType)
    if (confidence) params.set('confidence', confidence)
    if (source) params.set('source', source)
    params.set('pageSize', '50')

    setLoading(true)
    setError(null)
    fetch(`/api/admin/reviews?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json()).error ?? 'Failed to load reviews')
        return res.json() as Promise<ReviewsListResponse>
      })
      .then((data) => {
        setReviews(data.reviews)
        setTotal(data.total)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load reviews'))
      .finally(() => setLoading(false))
  }, [status, reviewType, confidence, source, refreshKey])

  const selectedIndex = reviews.findIndex((r) => r.id === selected)
  const selectedReview = selectedIndex >= 0 ? reviews[selectedIndex] : null

  function refresh() {
    setRefreshKey((k) => k + 1)
  }

  // Bulk approval is offered only for high-confidence pending reviews. One request
  // per review (each applies its own fix), so a long run can't hit a server timeout.
  const canBulkApprove = status === 'PENDING' && confidence === 'HIGH' && reviews.length > 0
  async function approveAllShown() {
    const ids = reviews.map((r) => r.id)
    let failed = 0
    setBulk({ done: 0, total: ids.length })
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i]
      try {
        const res = await fetch(`/api/admin/reviews/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'APPROVED', reviewerNotes: 'Bulk-approved (high confidence)' }),
        })
        if (!res.ok) failed++
      } catch {
        failed++
      }
      setBulk({ done: i + 1, total: ids.length })
    }
    setBulk(null)
    setConfirmBulk(false)
    showToast(failed ? `Approved ${ids.length - failed}; ${failed} failed — they're still in the list` : `Approved ${ids.length} reviews`, failed ? 'error' : 'success')
    setSelected(null)
    refresh()
  }

  // Like email triage: after a single approve/reject/defer, jump straight to
  // the next review in the current list rather than closing the panel.
  function advance() {
    const next = reviews[selectedIndex + 1]
    setSelected(next ? next.id : null)
  }

  const list = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass}>
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s === 'ALL' ? 'All statuses' : s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
        </select>
        <select value={reviewType} onChange={(e) => setReviewType(e.target.value)} className={selectClass}>
          <option value="">All types</option>
          {TYPE_OPTIONS.map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
        </select>
        <select value={confidence} onChange={(e) => setConfidence(e.target.value)} className={selectClass}>
          <option value="">All confidence</option>
          {CONFIDENCE_OPTIONS.map((c) => <option key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase()}</option>)}
        </select>
        <input
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder="Source (e.g. wikidata)"
          className={`${selectClass} w-44`}
        />
      </div>

      {!loading && !error && (
        <div className="flex items-center justify-between gap-3">
          <p className="font-body text-xs text-text-tertiary">
            {total} review{total === 1 ? '' : 's'}{total > reviews.length ? ` · showing ${reviews.length}` : ''}
          </p>
          {canBulkApprove && (
            <button onClick={() => setConfirmBulk(true)} className="text-xs font-body font-semibold text-burgundy hover:underline">
              Approve all {reviews.length} shown
            </button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmBulk}
        title={`Approve ${reviews.length} high-confidence reviews?`}
        message={
          bulk
            ? `Approving… ${bulk.done} of ${bulk.total}`
            : `Each review's proposed fix is applied as researched, without your edits. Reviews you haven't opened are included — spot-check a few first.`
        }
        confirmLabel="Approve all"
        busy={!!bulk}
        onConfirm={approveAllShown}
        onCancel={() => setConfirmBulk(false)}
      />

      <div className="bg-white border border-border rounded-xl overflow-hidden">
        {loading ? (
          <p className="px-6 py-5 font-body text-sm text-text-tertiary">Loading…</p>
        ) : error ? (
          <p className="px-6 py-5 font-body text-sm text-red-600">{error}</p>
        ) : reviews.length === 0 ? (
          <p className="px-6 py-5 font-body text-sm text-text-tertiary">No reviews match these filters.</p>
        ) : (
          <ul className="divide-y divide-border">
            {reviews.map((review) => (
              <li key={review.id}>
                <button
                  onClick={() => setSelected(review.id)}
                  className={`w-full text-left px-6 py-3.5 hover:bg-surface transition-colors ${selected === review.id ? 'bg-burgundy/5' : ''}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${CONFIDENCE_DOT[review.confidence]}`} aria-hidden />
                    <span className="font-body text-sm font-semibold text-text-primary truncate">{review.entityName ?? 'New record'}</span>
                    <span className={`inline-block text-[10px] font-body font-semibold px-1.5 py-0.5 rounded flex-shrink-0 ${ENTITY_BADGE[review.entityType]}`}>
                      {review.entityType}
                    </span>
                    {review.batchId && (
                      <span className="inline-block text-[10px] font-body font-semibold px-1.5 py-0.5 rounded bg-tag text-text-secondary flex-shrink-0">
                        Batch
                      </span>
                    )}
                  </div>
                  <p className="font-body text-xs text-text-secondary mt-1 truncate">{summarize(review)}</p>
                  <p className="font-body text-[11px] text-text-tertiary mt-0.5">{review.source}</p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )

  const panel = selectedReview ? (
    <ReviewDetailPanel review={selectedReview} onClose={() => setSelected(null)} onChanged={refresh} onAdvance={advance} />
  ) : null

  return <CrmListPanelLayout list={list} panel={panel} onClose={() => setSelected(null)} />
}
