import Link from 'next/link'
import prisma from '@/lib/prisma'
import { formatName } from '@/lib/utils/formatName'
import { isCurrentCardinal } from '@/lib/utils/personStatus'
import { ARCHBISHOP_TIER_SEE_TYPES, formatSeeName, type SeeTypeLike } from '@/lib/utils/formatSeeName'
import { BishopListClient, type BishopRow } from './BishopListClient'
import { type Prisma } from '@prisma/client'

export const dynamic = 'force-dynamic'

const personSelect = {
  id: true,
  firstName: true,
  middleName: true,
  lastName: true,
  suffix: true,
  religiousOrder: true,
  portraitUrl: true,
  slug: true,
  updatedAt: true,
  verificationStatus: true,
  scope: true,
  cardinalate: { select: { id: true, dateEnded: true } },
  assignments: {
    where: { isCurrent: true },
    select: { role: true, see: { select: { name: true, seeType: true, namePrefixOverride: true } } },
    take: 1,
    orderBy: { startDate: 'desc' },
  },
} satisfies Prisma.PersonSelect

type AdminBishop = Prisma.PersonGetPayload<{ select: typeof personSelect }>

function getRank(
  cardinalate: { id: string; dateEnded: Date | null } | null,
  assignments: Array<{ role: string; see: { seeType: SeeTypeLike } }>,
): 'Cardinal' | 'Archbishop' | 'Bishop' {
  if (cardinalate && !cardinalate.dateEnded) return 'Cardinal'
  const a = assignments[0]
  if (a && ARCHBISHOP_TIER_SEE_TYPES.has(a.see.seeType) && a.role !== 'auxiliary') return 'Archbishop'
  return 'Bishop'
}


export default async function AdminBishopsPage() {
  const persons: AdminBishop[] = await prisma.person.findMany({
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    select: personSelect,
  })

  const rows: BishopRow[] = persons.map((p: AdminBishop) => ({
    id: p.id,
    slug: p.slug,
    displayName: formatName(p, { honorific: false, isCardinal: isCurrentCardinal(p) }),
    rank: getRank(p.cardinalate, p.assignments),
    verificationStatus: p.verificationStatus,
    scope: p.scope,
    portraitUrl: p.portraitUrl,
    currentSee: p.assignments[0] ? formatSeeName(p.assignments[0].see.name, p.assignments[0].see.seeType, p.assignments[0].see.namePrefixOverride) : null,
    currentRole: p.assignments[0]?.role ?? null,
    updatedAt: p.updatedAt.toISOString(),
  }))

  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-2xl font-semibold text-text-primary">Bishops</h1>
        <Link
          href="/admin/bishops/new"
          className="px-4 py-2 bg-burgundy text-white text-sm font-body font-semibold rounded-lg hover:bg-burgundy/90 transition-colors"
        >
          Add New Bishop
        </Link>
      </div>
      <BishopListClient bishops={rows} />
    </>
  )
}
