import prisma from '@/lib/prisma'
import { isCurrentCardinal } from '@/lib/utils/personStatus'
import { ARCHBISHOP_TIER_SEE_TYPES, type SeeTypeLike } from '@/lib/utils/formatSeeName'
import { formatName } from '@/lib/utils/formatName'
import { type Prisma } from '@prisma/client'
import { ReviewsPageClient } from './ReviewsPageClient'
import type { QualityReportData } from './DataQualityReports'

export const dynamic = 'force-dynamic'

const ORDINARY_ROLES = new Set(['ordinary', 'diocesan_bishop', 'archbishop'])

const qualityPersonSelect = {
  id: true,
  firstName: true,
  middleName: true,
  lastName: true,
  suffix: true,
  religiousOrder: true,
  cardinalate: { select: { id: true, dateEnded: true } },
  assignments: {
    where: { isCurrent: true },
    orderBy: { startDate: 'desc' },
    select: {
      id: true,
      role: true,
      see: { select: { id: true, name: true, seeType: true } },
    },
  },
} satisfies Prisma.PersonSelect

const qualitySeeSelect = {
  id: true,
  name: true,
  seeType: true,
  assignments: {
    where: { isCurrent: true },
    orderBy: { startDate: 'desc' },
    select: {
      id: true,
      role: true,
      person: {
        select: {
          id: true,
          firstName: true,
          middleName: true,
          lastName: true,
          suffix: true,
          religiousOrder: true,
          cardinalate: { select: { id: true, dateEnded: true } },
        },
      },
    },
  },
} satisfies Prisma.SeeSelect

const qualityNamePersonSelect = {
  id: true,
  firstName: true,
  middleName: true,
  lastName: true,
  suffix: true,
  religiousOrder: true,
  cardinalate: { select: { id: true, dateEnded: true } },
} satisfies Prisma.PersonSelect

type QualityPerson = Prisma.PersonGetPayload<{ select: typeof qualityPersonSelect }>
type QualitySee = Prisma.SeeGetPayload<{ select: typeof qualitySeeSelect }>
type QualityNamePerson = Prisma.PersonGetPayload<{ select: typeof qualityNamePersonSelect }>

function seeLabel(see: { name: string; seeType: SeeTypeLike }) {
  const prefix = ARCHBISHOP_TIER_SEE_TYPES.has(see.seeType) ? 'Archdiocese of' : 'Diocese of'
  return `${prefix} ${see.name}`
}

function personLabel(person: {
  firstName: string
  middleName: string | null
  lastName: string
  suffix: string | null
  religiousOrder: { abbreviation: string } | null
  cardinalate: { id: string; dateEnded: Date | null } | null
}) {
  return formatName(person, { honorific: false, isCardinal: isCurrentCardinal(person) })
}

export default async function AdminReviewsPage() {
  const [peopleWithCurrentAssignments, sees, missingPortraits, missingCredits, pendingCount] = await Promise.all([
    prisma.person.findMany({
      where: { assignments: { some: { isCurrent: true } } },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: qualityPersonSelect,
    }),
    prisma.see.findMany({
      where: { dateSuppressed: null },
      orderBy: [{ seeType: 'asc' }, { name: 'asc' }],
      select: qualitySeeSelect,
    }),
    prisma.person.findMany({
      where: { portraitUrl: null },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 100,
      select: qualityNamePersonSelect,
    }),
    prisma.person.findMany({
      where: {
        portraitUrl: { not: null },
        OR: [{ photoCredit: null }, { photoCredit: '' }],
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 100,
      select: qualityNamePersonSelect,
    }),
    prisma.dataReview.count({ where: { status: 'PENDING' } }),
  ]) as [QualityPerson[], QualitySee[], QualityNamePerson[], QualityNamePerson[], number]

  const peopleWithDuplicateCurrentAssignments = peopleWithCurrentAssignments.filter((person) => person.assignments.length > 1)
  const seesWithAssignmentInfo = sees.map((see) => ({
    ...see,
    ordinaries: see.assignments.filter((a) => ORDINARY_ROLES.has(a.role)),
  }))
  const seesWithDuplicateCurrentOrdinaries = seesWithAssignmentInfo.filter((see) => see.ordinaries.length > 1)
  const seesMissingCurrentOrdinary = seesWithAssignmentInfo.filter((see) => see.ordinaries.length === 0)

  const qualityData: QualityReportData = {
    duplicateAssignments: peopleWithDuplicateCurrentAssignments.map((person) => ({
      id: person.id,
      name: personLabel(person),
      detail: person.assignments.map((a) => `${a.role} - ${seeLabel(a.see)}`).join('; '),
    })),
    duplicateOrdinaries: seesWithDuplicateCurrentOrdinaries.map((see) => ({
      id: see.id,
      name: seeLabel(see),
      detail: see.ordinaries.map((a) => personLabel(a.person)).join('; '),
    })),
    missingPortraits: missingPortraits.map((person) => ({ id: person.id, name: personLabel(person) })),
    missingCredits: missingCredits.map((person) => ({ id: person.id, name: personLabel(person) })),
    missingOrdinary: seesMissingCurrentOrdinary.map((see) => ({ id: see.id, name: seeLabel(see) })),
  }

  return <ReviewsPageClient qualityData={qualityData} pendingCount={pendingCount} />
}
