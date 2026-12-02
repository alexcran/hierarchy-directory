import prisma from '@/lib/prisma'
import { formatName } from '@/lib/utils/formatName'
import { isCurrentCardinal } from '@/lib/utils/personStatus'
import { ARCHBISHOP_TIER_SEE_TYPES, type SeeTypeLike } from '@/lib/utils/formatSeeName'
import { formatRoleTitle } from '@/lib/utils/formatTitle'
import { formatSeeName } from '@/lib/utils/formatSeeName'
import type { AssignmentRow } from '@/app/admin/(protected)/bishops/[id]/AssignmentsEditor'
import type { OrdinationData } from '@/app/admin/(protected)/bishops/[id]/OrdinationEditor'
import type { ConsecrationData } from '@/app/admin/(protected)/bishops/[id]/ConsecrationEditor'
import type { CardinalateData } from '@/app/admin/(protected)/bishops/[id]/CardinalateEditor'
import type { EducationRecord } from '@/app/admin/(protected)/bishops/[id]/EducationEditor'
import type { VaticanEventRecord } from '@/app/admin/(protected)/bishops/[id]/VaticanEventsEditor'
import { type Prisma } from '@prisma/client'

const bishopEditInclude = {
  cardinalate: true,
  religiousOrder: { select: { id: true, abbreviation: true } },
  assignments: {
    orderBy: { startDate: 'desc' },
    include: { see: { select: { id: true, name: true, seeType: true, namePrefixOverride: true } } },
  },
  priesthoodOrdination: {
    include: {
      ordainingBishop:  { select: { id: true, firstName: true, middleName: true, lastName: true, suffix: true } },
      incardinationSee: { select: { id: true, name: true } },
      ordinationSee:    { select: { id: true, name: true } },
    },
  },
  education: {
    orderBy: { ordinal: 'asc' },
  },
  vaticanEvents: {
    orderBy: { eventDate: 'desc' },
  },
  consecrations: {
    orderBy: { date: 'desc' },
    take: 1,
    include: {
      principalConsecrator: { select: { id: true, firstName: true, middleName: true, lastName: true, suffix: true } },
      coConsecrators: {
        orderBy: { ordinal: 'asc' },
        include: {
          coConsecrator: { select: { id: true, firstName: true, middleName: true, lastName: true, suffix: true } },
        },
      },
    },
  },
} satisfies Prisma.PersonInclude

type BishopEditPerson = Prisma.PersonGetPayload<{ include: typeof bishopEditInclude }>

function fmtDate(d: Date | null): string {
  return d ? d.toISOString().split('T')[0] : ''
}

export interface BishopEditData {
  id: string
  slug: string
  displayName: string
  currentTitle: string | null
  rank: 'Cardinal' | 'Archbishop' | 'Bishop'
  verificationStatus: string
  scope: string
  /** Pope who first appointed him to the episcopate — derived from his first episcopal assignment */
  elevatedByPope: string | null
  portraitUrl: string | null
  photoCredit: string | null
  formData: Record<string, string | null>
  religiousOrders: { id: string; fullName: string; abbreviation: string; commonName: string | null }[]
  assignments: AssignmentRow[]
  ordination: OrdinationData | null
  consecration: ConsecrationData | null
  cardinalate: CardinalateData | null
  education: EducationRecord[]
  vaticanEvents: VaticanEventRecord[]
}

function getRank(
  cardinalate: { id: string; dateEnded: Date | null } | null,
  assignments: Array<{ role: string; see: { seeType: SeeTypeLike } }>,
): 'Cardinal' | 'Archbishop' | 'Bishop' {
  if (cardinalate && !cardinalate.dateEnded) return 'Cardinal'
  const a = assignments[0]
  if (a && ARCHBISHOP_TIER_SEE_TYPES.has(a.see.seeType) && a.role !== 'auxiliary') return 'Archbishop'
  return 'Bishop'
}

export async function getBishopEditData(id: string): Promise<BishopEditData | null> {
  const [person, religiousOrders] = await Promise.all([
    prisma.person.findUnique({ where: { id }, include: bishopEditInclude }),
    prisma.religiousOrder.findMany({
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true, abbreviation: true, commonName: true },
    }),
  ])

  if (!person) return null
  const typedPerson = person as BishopEditPerson

  const educationRecords: EducationRecord[] = typedPerson.education.map((e) => ({
    id:           e.id,
    institution:  e.institution,
    degree:       e.degree ?? '',
    fieldOfStudy: e.fieldOfStudy ?? '',
    startYear:    e.startYear?.toString() ?? '',
    endYear:      e.endYear?.toString() ?? '',
    ordinal:      e.ordinal,
  }))

  const formData: Record<string, string | null> = {
    id:                  typedPerson.id,
    firstName:           typedPerson.firstName,
    middleName:          typedPerson.middleName,
    lastName:            typedPerson.lastName,
    suffix:              typedPerson.suffix,
    religiousOrderId:    typedPerson.religiousOrder?.id ?? null,
    styleOfAddress:      typedPerson.styleOfAddress,
    dateOfBirth:         fmtDate(typedPerson.dateOfBirth),
    dateOfDeath:         fmtDate(typedPerson.dateOfDeath),
    laicizedDate:        fmtDate(typedPerson.laicizedDate),
    laicizationReason:   typedPerson.laicizationReason,
    placeOfBirth:        typedPerson.placeOfBirth,
    motto:               typedPerson.motto,
    catholicHierarchyId: typedPerson.catholicHierarchyId,
    gcatholicId:         typedPerson.gcatholicId,
    wikidataId:          typedPerson.wikidataId,
    wikipediaUrl:        typedPerson.wikipediaUrl,
    diocesanBioUrl:      typedPerson.diocesanBioUrl,
  }

  const assignmentRows: AssignmentRow[] = typedPerson.assignments.map((a) => ({
    id:            a.id,
    seeId:         a.see.id,
    seeName:       formatSeeName(a.see.name, a.see.seeType, a.see.namePrefixOverride),
    role:          a.role,
    titleOverride: a.titleOverride,
    startDate:     fmtDate(a.startDate),
    installedDate: fmtDate(a.installedDate ?? null),
    endDate:       fmtDate(a.endDate ?? null),
    startReason:   a.startReason,
    endReason:     a.endReason,
    appointingPope: a.appointingPope,
    titularSee:    a.titularSee,
    titularArchbishop: a.titularArchbishop,
    isCurrent:     a.isCurrent,
  }))

  const ord = typedPerson.priesthoodOrdination
  const ordinationData: OrdinationData | null = ord ? {
    date:                          fmtDate(ord.date),
    location:                      ord.location ?? '',
    ordainingBishopId:             ord.ordainingBishopId,
    ordainingBishopName:           ord.ordainingBishop ? formatName(ord.ordainingBishop) : null,
    incardinationSeeId:            ord.incardinationSeeId,
    incardinationSeeName:          ord.incardinationSee?.name ?? null,
    ordinationSeeId:               ord.ordinationSeeId,
    ordinationSeeName:             ord.ordinationSee?.name ?? null,
    religiousInstituteAtOrdination: ord.religiousInstituteAtOrdination ?? null,
  } : null

  const con = typedPerson.consecrations[0] ?? null
  const consecrationData: ConsecrationData | null = con ? {
    id:                       con.id,
    date:                     fmtDate(con.date),
    location:                 con.location ?? '',
    principalConsecratorId:   con.principalConsecratorId,
    principalConsecratorName: con.principalConsecrator ? formatName(con.principalConsecrator) : null,
    coConsecrators:           con.coConsecrators.map((cc) => ({
      id:   cc.coConsecrator.id,
      name: formatName(cc.coConsecrator),
    })),
  } : null

  const card = typedPerson.cardinalate
  const cardinalateData: CardinalateData | null = card ? {
    dateCreated:   fmtDate(card.dateCreated),
    cardinalOrder: card.cardinalOrder,
    titularChurch: card.titularChurch ?? '',
    isElector:     card.isElector,
    dateEnded:     fmtDate(card.dateEnded),
    endReason:     card.endReason ?? '',
  } : null

  const vaticanEventRecords: VaticanEventRecord[] = typedPerson.vaticanEvents.map((e) => ({
    id:           e.id,
    eventType:    e.eventType,
    eventDate:    fmtDate(e.eventDate),
    eventEndDate: e.eventEndDate ? fmtDate(e.eventEndDate) : null,
    description:  e.description,
  }))

  const rank = getRank(typedPerson.cardinalate, typedPerson.assignments)
  const currentAssignment = typedPerson.assignments.find((a) => a.isCurrent) ?? null
  const currentTitle = currentAssignment
    ? formatRoleTitle(currentAssignment.role, formatSeeName(currentAssignment.see.name, currentAssignment.see.seeType, currentAssignment.see.namePrefixOverride), currentAssignment.see.seeType)
    : null

  return {
    id: typedPerson.id,
    slug: typedPerson.slug,
    displayName: formatName(typedPerson, { isCardinal: isCurrentCardinal(typedPerson) }),
    currentTitle,
    rank,
    verificationStatus: typedPerson.verificationStatus,
    scope: typedPerson.scope,
    elevatedByPope: typedPerson.elevatedByPope,
    portraitUrl: typedPerson.portraitUrl,
    photoCredit: typedPerson.photoCredit,
    formData,
    religiousOrders,
    assignments: assignmentRows,
    ordination: ordinationData,
    consecration: consecrationData,
    cardinalate: cardinalateData,
    education: educationRecords,
    vaticanEvents: vaticanEventRecords,
  }
}
