'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { BishopPortrait } from '@/components/bishop/BishopPortrait'
import { PanelCloseButton } from '@/components/admin/PanelCloseButton'
import { useScrolledPast } from '@/hooks/useScrolledPast'
import { AssignmentsEditor } from './[id]/AssignmentsEditor'
import { PortraitUploader } from './[id]/PortraitUploader'
import { PanelIdentitySection } from './PanelIdentitySection'
import { SacramentsSection } from './SacramentsSection'
import type { BishopEditData } from '@/lib/admin/bishopEditData'

interface Props {
  personId: string
  onClose: () => void
  onChanged: () => void
}

const RANK_STYLE: Record<string, string> = {
  Cardinal:   'bg-red-50 text-red-700',
  Archbishop: 'bg-green-50 text-green-700',
  Bishop:     'bg-green-50 text-green-700',
}

function CollapsedSection({ title, summary, children }: { title: string; summary: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section>
      <button onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between gap-3 py-2 text-left group">
        <span className="min-w-0">
          <span className="font-body text-xs font-semibold text-text-secondary uppercase tracking-wide">{title}</span>
          <span className="font-body text-sm text-text-primary ml-2 truncate">{summary}</span>
        </span>
        <span className="flex-shrink-0 text-xs font-body text-text-tertiary group-hover:text-text-primary">{open ? '▾' : '▸'}</span>
      </button>
      {open && <div className="mt-2">{children}</div>}
    </section>
  )
}

export function BishopDetailPanel({ personId, onClose, onChanged }: Props) {
  const [data, setData] = useState<BishopEditData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { scrolled, onScroll } = useScrolledPast()

  useEffect(() => {
    setLoading(true)
    setError(null)
    setData(null)
    fetch(`/api/admin/bishops/${personId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Failed to load bishop')
        return res.json() as Promise<BishopEditData>
      })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load bishop'))
      .finally(() => setLoading(false))
  }, [personId])

  function setFormField(field: string, value: string) {
    setData((prev) => (prev ? { ...prev, formData: { ...prev.formData, [field]: value } } : prev))
  }

  if (loading) {
    return <div className="flex flex-col h-full items-center justify-center p-10 text-sm font-body text-text-tertiary">Loading…</div>
  }

  if (error || !data) {
    return (
      <div className="flex flex-col h-full items-center justify-center p-10 gap-3">
        <p className="text-sm font-body text-red-600">{error ?? 'Bishop not found'}</p>
        <button onClick={onClose} className="text-sm font-body text-burgundy hover:underline">Close</button>
      </div>
    )
  }

  return (
    <div className="relative h-full">
      <div className={`absolute top-0 left-0 right-0 h-[108px] z-10 bg-white px-6 py-4 border-b transition-colors ${scrolled ? 'border-border' : 'border-transparent'}`}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BishopPortrait src={data.portraitUrl} name={data.displayName} width={48} height={48} />
            <div className="min-w-0">
              <p className="font-body text-base font-semibold text-text-primary truncate">{data.displayName}</p>
              <p className="font-body text-xs text-text-secondary truncate">
                <span className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded mr-1.5 ${RANK_STYLE[data.rank]}`}>
                  {data.rank}
                </span>
                {data.currentTitle}
              </p>
            </div>
          </div>
          <PanelCloseButton onClose={onClose} />
        </div>
        <div className="flex items-center gap-4 mt-3">
          <Link href={`/bishops/${data.slug}`} target="_blank" className="text-xs font-body text-text-secondary hover:text-text-primary transition-colors">
            View on site →
          </Link>
          <Link href={`/admin/bishops/${data.id}`} className="text-xs font-body text-burgundy hover:underline">
            Full record →
          </Link>
        </div>
      </div>

      <div className="absolute top-[108px] left-0 right-0 bottom-0 overflow-y-auto px-6 py-5 space-y-6" onScroll={onScroll}>
        {/* Primary editing surface — no collapse heading, always visible first. */}
        <section>
          <h3 className="font-body text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">Assignments</h3>
          <AssignmentsEditor personId={data.id} initial={data.assignments} />
        </section>

        <section>
          <h3 className="font-body text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">Sacraments</h3>
          <SacramentsSection
            personId={data.id}
            ordination={data.ordination}
            consecration={data.consecration}
            cardinalate={data.cardinalate}
            education={data.education}
            vaticanEvents={data.vaticanEvents}
          />
        </section>

        <CollapsedSection
          title="Identity"
          summary={`${data.displayName.replace(/^(Most Rev\.|His Eminence|The Reverend)\s*/, '')}${data.formData.dateOfBirth ? ` · Born ${data.formData.dateOfBirth.slice(0, 4)}` : ''}`}
        >
          <PanelIdentitySection
            personId={data.id}
            formData={data.formData}
            religiousOrders={data.religiousOrders}
            verificationStatus={data.verificationStatus}
            scope={data.scope}
            elevatedByPope={data.elevatedByPope}
            onFieldSaved={setFormField}
            onMetaSaved={(field, value) => { setData((prev) => (prev ? { ...prev, [field]: value } : prev)); onChanged() }}
          />
        </CollapsedSection>

        <CollapsedSection title="Portrait" summary={data.photoCredit ?? (data.portraitUrl ? 'No credit' : 'No portrait')}>
          <div className="flex items-center gap-3 mb-3">
            {data.portraitUrl && (
              <Image src={data.portraitUrl} alt="" width={40} height={40} className="rounded-md object-cover w-10 h-10" />
            )}
          </div>
          <PortraitUploader personId={data.id} currentUrl={data.portraitUrl} currentPhotoCredit={data.photoCredit} />
        </CollapsedSection>

        <div className="pt-2 border-t border-border">
          <Link href={`/admin/bishops/${data.id}`} className="text-sm font-body font-semibold text-burgundy hover:underline">
            Full record →
          </Link>
        </div>
      </div>
    </div>
  )
}
