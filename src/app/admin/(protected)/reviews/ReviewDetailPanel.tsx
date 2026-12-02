'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useToast } from '@/components/ui/Toast'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PanelCloseButton } from '@/components/admin/PanelCloseButton'
import { useScrolledPast } from '@/hooks/useScrolledPast'
import type { ReviewRow, ReviewsListResponse } from './types'
import { getResearch, type ReviewFix, type ReviewResearch } from '@/lib/research/types'
import { ReviewResearchSection } from './ReviewResearchSection'
import { ReviewRecordEditor } from './ReviewRecordEditor'

interface Props {
  review: ReviewRow
  onClose: () => void
  onChanged: () => void
  /** Called instead of onClose after a successful single-item action, like email triage. */
  onAdvance: () => void
}

const TYPE_LABELS: Record<string, string> = {
  FIELD_DISCREPANCY: 'Field Discrepancy',
  MISSING_DATA: 'Missing Data',
  RELATIONSHIP_DISCREPANCY: 'Relationship Discrepancy',
  SUGGESTED_NEW_ENTITY: 'Suggested New Entity',
  DATA_INTEGRITY: 'Data Integrity',
}

const CONFIDENCE_BADGE: Record<string, string> = {
  HIGH: 'bg-green-50 text-green-700',
  MEDIUM: 'bg-amber-50 text-amber-700',
  LOW: 'bg-red-50 text-red-700',
}

const buttonBase = 'px-4 py-2 text-sm font-body font-semibold rounded-lg disabled:opacity-50 transition-colors'

export function ReviewDetailPanel({ review, onClose, onChanged, onAdvance }: Props) {
  const { showToast } = useToast()
  const [reviewerNotes, setReviewerNotes] = useState(review.reviewerNotes ?? '')
  const [status, setStatus] = useState<'idle' | 'saving' | 'error'>('idle')
  const [error, setError] = useState('')
  const [batchSiblings, setBatchSiblings] = useState<ReviewRow[] | null>(null)
  const [confirmBatchAction, setConfirmBatchAction] = useState<'APPROVED' | 'REJECTED' | null>(null)
  const [batchBusy, setBatchBusy] = useState(false)
  const { scrolled, onScroll } = useScrolledPast()
  const undecidedCount = batchSiblings?.filter((s) => s.status === 'PENDING' || s.status === 'DEFERRED').length ?? 0
  const [research, setResearch] = useState<ReviewResearch | null>(() => getResearch(review.suggestedData))
  const [fixDraft, setFixDraft] = useState<ReviewFix | null>(() => getResearch(review.suggestedData)?.fix ?? null)
  const canResearch = !!review.entityPersonId && (review.reviewType === 'DATA_INTEGRITY' || review.reviewType === 'RELATIONSHIP_DISCREPANCY')
  const decided = review.status === 'APPROVED' || review.status === 'REJECTED'
  const fixPending = !!fixDraft && !research?.appliedAt &&
    (fixDraft.updates.some((u) => u.include) || fixDraft.creates.some((c) => c.include))

  useEffect(() => {
    const stored = getResearch(review.suggestedData)
    setResearch(stored)
    setFixDraft(stored?.fix ?? null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when switching reviews
  }, [review.id])

  function handleResearched(next: ReviewResearch) {
    setResearch(next)
    setFixDraft(next.fix)
    onChanged()
  }

  useEffect(() => {
    setReviewerNotes(review.reviewerNotes ?? '')
    setStatus('idle')
    setError('')
    setBatchSiblings(null)
    if (review.batchId) {
      fetch(`/api/admin/reviews?batchId=${encodeURIComponent(review.batchId)}&status=ALL&pageSize=100`)
        .then((res) => res.json() as Promise<ReviewsListResponse>)
        .then((data) => setBatchSiblings(data.reviews))
        .catch(() => setBatchSiblings(null))
    }
  }, [review.id, review.batchId, review.reviewerNotes])

  async function act(nextStatus: 'APPROVED' | 'REJECTED' | 'DEFERRED') {
    setStatus('saving')
    setError('')
    try {
      const res = await fetch(`/api/admin/reviews/${review.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          reviewerNotes: reviewerNotes || null,
          ...(nextStatus === 'APPROVED' && fixDraft ? { fix: fixDraft } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to update review')
      showToast(nextStatus === 'APPROVED' && fixPending ? 'Fix applied and review approved' : `Review ${nextStatus.toLowerCase()}`, 'success')
      onChanged()
      onAdvance()
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Failed to update review')
      showToast(err instanceof Error ? err.message : 'Failed to update review', 'error')
    }
  }

  async function actBatch(nextStatus: 'APPROVED' | 'REJECTED') {
    if (!review.batchId) return
    setBatchBusy(true)
    try {
      const res = await fetch('/api/admin/reviews/batch', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batchId: review.batchId, status: nextStatus, reviewerNotes: reviewerNotes || null }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to update batch')
      const failedCount = (data.failed as unknown[])?.length ?? 0
      showToast(
        failedCount > 0
          ? `Batch ${nextStatus.toLowerCase()}: ${data.applied.length} applied, ${failedCount} failed`
          : `Batch ${nextStatus.toLowerCase()}: ${data.applied.length} applied`,
        failedCount > 0 ? 'error' : 'success',
      )
      onChanged()
      onClose()
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update batch', 'error')
    } finally {
      setBatchBusy(false)
      setConfirmBatchAction(null)
    }
  }

  return (
    <div className="relative h-full">
      <div className={`absolute top-0 left-0 right-0 h-[108px] z-10 bg-white px-6 py-4 flex items-start justify-between gap-4 border-b transition-colors ${scrolled ? 'border-border' : 'border-transparent'}`}>
        <div className="min-w-0">
          {review.entityHref ? (
            <Link href={review.entityHref} className="font-body text-base font-semibold text-burgundy hover:underline truncate block">
              {review.entityName ?? 'New record'}
            </Link>
          ) : (
            <p className="font-body text-base font-semibold text-text-primary truncate">{review.entityName ?? 'New record'}</p>
          )}
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <span className="inline-block text-xs font-body font-semibold px-2 py-0.5 rounded-md bg-tag text-text-secondary">
              {TYPE_LABELS[review.reviewType]}
            </span>
            <span className={`inline-block text-xs font-body font-semibold px-2 py-0.5 rounded-md ${CONFIDENCE_BADGE[review.confidence]}`}>
              {review.confidence}
            </span>
            <span className="font-body text-xs text-text-tertiary">
              {review.sourceUrl ? (
                <a href={review.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-burgundy hover:underline">{review.source}</a>
              ) : review.source}
            </span>
          </div>
        </div>
        <PanelCloseButton onClose={onClose} />
      </div>

      <div className="absolute top-[108px] left-0 right-0 bottom-[132px] overflow-y-auto px-6 py-5 space-y-5" onScroll={onScroll}>
        {review.reviewType === 'SUGGESTED_NEW_ENTITY' ? (
          <div>
            <p className="font-body text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">Proposed record</p>
            <pre className="font-body text-xs bg-surface border border-border rounded-lg p-4 overflow-x-auto whitespace-pre-wrap">
              {JSON.stringify(review.suggestedData, null, 2)}
            </pre>
          </div>
        ) : review.field ? (
          <div>
            <p className="font-body text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">{review.field}</p>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-body text-sm text-text-tertiary line-through">{review.currentValue ?? '(empty)'}</span>
              <span className="text-text-tertiary">→</span>
              <span className="font-body text-sm font-semibold text-text-primary bg-green-50 px-2 py-0.5 rounded">{review.suggestedValue ?? '(empty)'}</span>
            </div>
          </div>
        ) : null}

        <div>
          <p className="font-body text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">Agent reasoning</p>
          <p className="font-body text-sm text-text-primary whitespace-pre-wrap">{review.agentNotes}</p>
        </div>

        {canResearch && (
          <ReviewResearchSection
            reviewId={review.id}
            research={research}
            fix={fixDraft}
            onFixChange={setFixDraft}
            onResearched={handleResearched}
            editable={!decided}
          />
        )}

        {review.entityPersonId && !decided && (
          <ReviewRecordEditor personId={review.entityPersonId} defaultOpen={!!research && !research.fix} />
        )}

        {batchSiblings && batchSiblings.length > 1 && (
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-surface border-b border-border font-body text-xs font-semibold text-text-secondary">
              {batchSiblings.length} items in this batch
            </div>
            <ul className="divide-y divide-border">
              {batchSiblings.map((sibling) => (
                <li key={sibling.id} className="px-4 py-2 font-body text-xs text-text-secondary">
                  {sibling.entityName ?? 'New record'} — {TYPE_LABELS[sibling.reviewType]} ({sibling.status})
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <label className="block text-xs font-body font-semibold text-text-secondary mb-1 uppercase tracking-wide">Reviewer notes</label>
          <textarea
            value={reviewerNotes}
            onChange={(e) => setReviewerNotes(e.target.value)}
            rows={3}
            className="w-full px-3 py-2 text-sm font-body border border-border rounded-lg bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-burgundy/30 focus:border-burgundy transition-colors"
          />
        </div>

        {status === 'error' && <p className="font-body text-sm text-red-600">{error}</p>}
      </div>

      <div className="absolute bottom-0 left-0 right-0 z-10 bg-white border-t border-border px-6 py-4 space-y-3">
        <div className="flex gap-3">
          <button onClick={() => act('APPROVED')} disabled={status === 'saving'} className={`${buttonBase} bg-burgundy text-white hover:bg-burgundy/90`}>
            {fixPending ? 'Apply fix & approve' : 'Approve'}
          </button>
          <button onClick={() => act('REJECTED')} disabled={status === 'saving'} className={`${buttonBase} border border-border text-text-secondary hover:text-text-primary hover:bg-surface`}>
            Reject
          </button>
          <button onClick={() => act('DEFERRED')} disabled={status === 'saving'} className={`${buttonBase} text-text-tertiary hover:text-text-primary`}>
            Defer
          </button>
        </div>

        {batchSiblings && batchSiblings.length > 1 && undecidedCount > 0 && (
          <div className="flex gap-3 pt-2 border-t border-border">
            <button onClick={() => setConfirmBatchAction('APPROVED')} className="text-sm font-body font-semibold text-burgundy hover:underline">
              Approve all {undecidedCount} undecided in batch
            </button>
            <button onClick={() => setConfirmBatchAction('REJECTED')} className="text-sm font-body text-text-secondary hover:underline">
              Reject all
            </button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmBatchAction !== null}
        title={confirmBatchAction === 'APPROVED' ? 'Approve entire batch?' : 'Reject entire batch?'}
        message={`This will ${confirmBatchAction === 'APPROVED' ? 'approve and auto-apply' : 'reject'} the ${undecidedCount} undecided reviews in this batch.`}
        confirmLabel={confirmBatchAction === 'APPROVED' ? 'Approve all' : 'Reject all'}
        busy={batchBusy}
        onConfirm={() => confirmBatchAction && actBatch(confirmBatchAction)}
        onCancel={() => setConfirmBatchAction(null)}
      />
    </div>
  )
}
