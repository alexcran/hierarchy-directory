'use client'
import { useState } from 'react'
import { getPopeForDate } from '@/lib/utils/papalReigns'
import { OrdinationEditor, type OrdinationData } from './[id]/OrdinationEditor'
import { ConsecrationEditor, type ConsecrationData } from './[id]/ConsecrationEditor'
import { CardinalateEditor, type CardinalateData } from './[id]/CardinalateEditor'
import { EducationEditor, type EducationRecord } from './[id]/EducationEditor'
import { VaticanEventsEditor, type VaticanEventRecord } from './[id]/VaticanEventsEditor'

interface Props {
  personId: string
  ordination: OrdinationData | null
  consecration: ConsecrationData | null
  cardinalate: CardinalateData | null
  education: EducationRecord[]
  vaticanEvents: VaticanEventRecord[]
}

type Editing = 'ordination' | 'consecration' | 'cardinalate' | 'education' | 'events' | null

function fmtDate(d: string | undefined): string | null {
  if (!d) return null
  return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

function SummaryRow({ label, detail, actionLabel, onEdit, isEditing }: { label: string; detail: string; actionLabel?: string; onEdit: () => void; isEditing: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 border-b border-border last:border-b-0">
      <span className="text-sm font-body text-text-primary">
        <span className="font-semibold">{label}:</span> {detail}
      </span>
      <button onClick={onEdit} className="flex-shrink-0 text-xs font-body text-text-tertiary hover:text-text-primary transition-colors">
        {isEditing ? 'Close' : (actionLabel ?? 'Edit')}
      </button>
    </div>
  )
}

// Compact "one-line summary + [Edit] reveals the full editor" section, folding
// Ordination/Consecration/Cardinalate/Education/Vatican Events into the same
// row treatment rather than separate always-visible cards — same reveal-on-
// click idiom VaticanEventsEditor already used at the row level, applied here
// at the section level.
export function SacramentsSection({ personId, ordination, consecration, cardinalate, education, vaticanEvents }: Props) {
  const creatingPope = cardinalate?.dateCreated ? getPopeForDate(new Date(`${cardinalate.dateCreated}T00:00:00Z`)) : null
  const [editing, setEditing] = useState<Editing>(null)

  function toggle(key: Exclude<Editing, null>) {
    setEditing((prev) => (prev === key ? null : key))
  }

  return (
    <div>
      <SummaryRow
        label="Ordained priest"
        detail={fmtDate(ordination?.date) ?? 'Not recorded'}
        onEdit={() => toggle('ordination')}
        isEditing={editing === 'ordination'}
      />
      {editing === 'ordination' && <div className="py-3"><OrdinationEditor personId={personId} initial={ordination} /></div>}

      <SummaryRow
        label="Ordained bishop"
        detail={
          consecration?.date
            ? `${fmtDate(consecration.date)}${consecration.principalConsecratorName ? ` · by ${consecration.principalConsecratorName}` : ''}`
            : 'Not recorded'
        }
        onEdit={() => toggle('consecration')}
        isEditing={editing === 'consecration'}
      />
      {editing === 'consecration' && <div className="py-3"><ConsecrationEditor personId={personId} initial={consecration} /></div>}

      {cardinalate && (
        <>
          <SummaryRow
            label="Created cardinal"
            detail={cardinalate.dateCreated ? [fmtDate(cardinalate.dateCreated), creatingPope && `by Pope ${creatingPope}`].filter(Boolean).join(' · ') : 'Not recorded'}
            onEdit={() => toggle('cardinalate')}
            isEditing={editing === 'cardinalate'}
          />
          {editing === 'cardinalate' && <div className="py-3"><CardinalateEditor personId={personId} initial={cardinalate} /></div>}
        </>
      )}
      {!cardinalate && (
        <SummaryRow
          label="Created cardinal"
          detail="—"
          actionLabel="+ Add"
          onEdit={() => toggle('cardinalate')}
          isEditing={editing === 'cardinalate'}
        />
      )}
      {editing === 'cardinalate' && !cardinalate && <div className="py-3"><CardinalateEditor personId={personId} initial={cardinalate} /></div>}

      <SummaryRow
        label="Education"
        detail={education.length > 0 ? `${education.length} record${education.length === 1 ? '' : 's'}` : 'No records'}
        actionLabel={education.length > 0 ? 'Edit' : '+ Add'}
        onEdit={() => toggle('education')}
        isEditing={editing === 'education'}
      />
      {editing === 'education' && <div className="py-3"><EducationEditor personId={personId} initial={education} /></div>}

      <SummaryRow
        label="Vatican Events"
        detail={vaticanEvents.length > 0 ? `${vaticanEvents.length} record${vaticanEvents.length === 1 ? '' : 's'}` : 'No records'}
        actionLabel={vaticanEvents.length > 0 ? 'Edit' : '+ Add'}
        onEdit={() => toggle('events')}
        isEditing={editing === 'events'}
      />
      {editing === 'events' && <div className="py-3"><VaticanEventsEditor personId={personId} initial={vaticanEvents} /></div>}
    </div>
  )
}
