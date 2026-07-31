'use client'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { DataQualityReports, type QualityReportData } from './DataQualityReports'
import { PendingReviewsBoard } from './PendingReviewsBoard'

interface Props {
  qualityData: QualityReportData
  pendingCount: number
}

export function ReviewsPageClient({ qualityData, pendingCount }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const view = searchParams.get('view') === 'quality' ? 'quality' : 'pending'

  function setView(next: 'pending' | 'quality') {
    const params = new URLSearchParams(searchParams.toString())
    if (next === 'pending') params.delete('view')
    else params.set('view', next)
    // Switching views also clears the selected-item panel from the other view.
    params.delete('selected')
    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  return (
    <>
      <div className="mb-8">
        <h1 className="font-display text-2xl font-semibold text-text-primary">Reviews</h1>
        <p className="font-body text-sm text-text-secondary mt-2 max-w-2xl">
          Pending corrections and suggestions from the data-review system, plus the existing data-quality reports.
        </p>
      </div>

      <div className="flex items-center gap-1 mb-6 border-b border-border">
        <button
          onClick={() => setView('pending')}
          className={`px-4 py-2 text-sm font-body border-b-2 transition-colors ${
            view === 'pending' ? 'border-burgundy text-burgundy font-semibold' : 'border-transparent text-text-secondary hover:text-text-primary'
          }`}
        >
          Pending Reviews{pendingCount > 0 ? ` (${pendingCount})` : ''}
        </button>
        <button
          onClick={() => setView('quality')}
          className={`px-4 py-2 text-sm font-body border-b-2 transition-colors ${
            view === 'quality' ? 'border-burgundy text-burgundy font-semibold' : 'border-transparent text-text-secondary hover:text-text-primary'
          }`}
        >
          Data Quality Reports
        </button>
      </div>

      {view === 'quality' ? <DataQualityReports data={qualityData} /> : <PendingReviewsBoard />}
    </>
  )
}
