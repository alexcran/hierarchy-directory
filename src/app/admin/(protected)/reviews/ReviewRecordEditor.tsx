'use client'
import { useEffect, useState } from 'react'
import { AssignmentsEditor } from '../bishops/[id]/AssignmentsEditor'
import type { BishopEditData } from '@/lib/admin/bishopEditData'

/** Collapsible assignments editor for the review's bishop, so fixes can be made without leaving the review. */
export function ReviewRecordEditor({ personId, defaultOpen }: { personId: string; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  const [data, setData] = useState<BishopEditData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => setOpen(defaultOpen), [personId, defaultOpen])

  useEffect(() => {
    if (!open || data?.id === personId) return
    setError(null)
    fetch(`/api/admin/bishops/${personId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Failed to load bishop')
        return res.json() as Promise<BishopEditData>
      })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load bishop'))
  }, [open, personId, data?.id])

  return (
    <section className="border-t border-border pt-4">
      <button onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between text-left group">
        <span className="font-body text-xs font-semibold text-text-secondary uppercase tracking-wide">Edit record</span>
        <span className="text-xs font-body text-text-tertiary group-hover:text-text-primary">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="mt-3">
          {error ? (
            <p className="font-body text-sm text-red-600">{error}</p>
          ) : !data || data.id !== personId ? (
            <p className="font-body text-sm text-text-tertiary">Loading…</p>
          ) : (
            <>
              <p className="font-body text-xs text-text-tertiary mb-2">
                Changes here save immediately. Approve the review afterwards to mark it handled.
              </p>
              <AssignmentsEditor key={personId} personId={personId} initial={data.assignments} />
            </>
          )}
        </div>
      )}
    </section>
  )
}
