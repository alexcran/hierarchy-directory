import { notFound } from 'next/navigation'
import Link from 'next/link'
import prisma from '@/lib/prisma'
import { formatName } from '@/lib/utils/formatName'
import { isCurrentCardinal } from '@/lib/utils/personStatus'
import { getBishopEditData } from '@/lib/admin/bishopEditData'
import { BishopEditForm } from './BishopEditForm'
import { PortraitUploader } from './PortraitUploader'
import { CardinalateEditor } from './CardinalateEditor'
import { AssignmentsEditor } from './AssignmentsEditor'
import { OrdinationEditor } from './OrdinationEditor'
import { ConsecrationEditor } from './ConsecrationEditor'
import { EducationEditor } from './EducationEditor'
import { VaticanEventsEditor } from './VaticanEventsEditor'
import { Section } from './Section'
import { ElevatedByPopeRow } from '../PanelIdentitySection'
import { BreadcrumbSetter } from '@/components/admin/BreadcrumbSetter'
import { BishopPortrait } from '@/components/bishop/BishopPortrait'

export const dynamic = 'force-dynamic'

const RANK_STYLE: Record<string, string> = {
  Cardinal:   'bg-red-50 text-red-700',
  Archbishop: 'bg-green-50 text-green-700',
  Bishop:     'bg-green-50 text-green-700',
}

const VERIFICATION_DOT: Record<string, string> = {
  UNVERIFIED: 'bg-red-600',
  PARTIALLY_VERIFIED: 'bg-amber-600',
  VERIFIED: 'bg-green-600',
}

const JUMP_NAV = [
  { id: 'identity', label: 'Identity' },
  { id: 'portrait', label: 'Portrait' },
  { id: 'assignments', label: 'Assignments' },
  { id: 'sacraments', label: 'Sacraments' },
  { id: 'education', label: 'Education' },
  { id: 'vatican-events', label: 'Vatican Events' },
]

export async function generateMetadata({ params }: { params: { id: string } }) {
  const person = await prisma.person.findUnique({
    where: { id: params.id },
    select: { firstName: true, middleName: true, lastName: true, suffix: true, cardinalate: { select: { id: true, dateEnded: true } } },
  })
  if (!person) return { title: 'Bishop' }
  return { title: `${formatName(person, { isCardinal: isCurrentCardinal(person) })} — Admin` }
}

export default async function BishopEditPage({ params }: { params: { id: string } }) {
  const data = await getBishopEditData(params.id)
  if (!data) notFound()

  return (
    <>
      <BreadcrumbSetter label={data.displayName} />

      {/* Sticky header */}
      <div className="sticky top-0 z-20 bg-background -mx-6 px-6 py-3 mb-2 border-b border-border">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BishopPortrait src={data.portraitUrl} name={data.displayName} width={40} height={40} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-display text-lg font-semibold text-text-primary truncate">{data.displayName}</h1>
                <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-md flex-shrink-0 ${RANK_STYLE[data.rank]}`}>
                  {data.rank}
                </span>
                <span
                  className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${VERIFICATION_DOT[data.verificationStatus] ?? 'bg-text-tertiary'}`}
                  title={data.verificationStatus.replace(/_/g, ' ')}
                />
              </div>
              {data.currentTitle && <p className="font-body text-xs text-text-secondary truncate">{data.currentTitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-4 flex-shrink-0">
            <Link href="/admin/bishops" className="text-sm font-body text-text-tertiary hover:text-text-primary transition-colors">
              ← Bishops
            </Link>
            <Link
              href={`/bishops/${data.slug}`}
              target="_blank"
              className="text-sm font-body text-text-secondary hover:text-text-primary transition-colors"
            >
              View on site ↗
            </Link>
          </div>
        </div>

        {/* Jump nav */}
        <nav className="flex items-center gap-1 mt-3 -mb-px overflow-x-auto">
          {JUMP_NAV.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className="px-3 py-1.5 text-xs font-body font-medium text-text-secondary hover:text-burgundy hover:bg-surface rounded-md whitespace-nowrap transition-colors"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </div>

      <div className="space-y-8">
        <Section id="identity" title="Identity">
          <div className="mb-4 max-w-md">
            <ElevatedByPopeRow pope={data.elevatedByPope} />
          </div>
          <BishopEditForm person={data.formData} religiousOrders={data.religiousOrders} />
        </Section>

        <Section id="portrait" title="Portrait">
          <PortraitUploader personId={data.id} currentUrl={data.portraitUrl} currentPhotoCredit={data.photoCredit} />
        </Section>

        <Section id="assignments" title="Assignments">
          <AssignmentsEditor personId={data.id} initial={data.assignments} />
        </Section>

        <Section id="sacraments" title="Sacraments">
          <CardinalateEditor personId={data.id} initial={data.cardinalate} />
          <OrdinationEditor personId={data.id} initial={data.ordination} />
          <ConsecrationEditor personId={data.id} initial={data.consecration} />
        </Section>

        <Section id="education" title="Education">
          <EducationEditor personId={data.id} initial={data.education} />
        </Section>

        <Section id="vatican-events" title="Vatican Events">
          <VaticanEventsEditor personId={data.id} initial={data.vaticanEvents} />
        </Section>
      </div>
    </>
  )
}
