import { NextRequest, NextResponse } from 'next/server'
import { Prisma, ReviewStatus, ReviewType, ReviewEntityType, ReviewConfidence } from '@prisma/client'
import prisma from '@/lib/prisma'
import { adminAuthCheck } from '@/lib/admin-auth'
import { adminError, requiredString } from '@/lib/admin/validators'
import { formatName } from '@/lib/utils/formatName'
import { formatSeeName } from '@/lib/utils/formatSeeName'

const DEFAULT_PAGE_SIZE = 25

interface RawReviewRow {
  id: string
  reviewType: ReviewType
  entityType: ReviewEntityType
  entityId: string | null
  field: string | null
  currentValue: string | null
  suggestedValue: string | null
  suggestedData: Prisma.JsonValue | null
  source: string
  sourceUrl: string | null
  sourceId: string | null
  confidence: ReviewConfidence
  agentNotes: string
  batchId: string | null
  status: ReviewStatus
  reviewerNotes: string | null
  reviewedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

function parseEnumParam<T extends string>(
  value: string | null,
  allowed: Record<string, T>,
  paramName: string,
): T | undefined {
  if (!value) return undefined
  const match = Object.values(allowed).find((v) => v === value)
  if (!match) throw new Error(`Invalid ${paramName}: ${value}`)
  return match
}

interface ResolvedEntity {
  name: string
  /** Link target in the admin panel — assignments are edited from their bishop's page. */
  href: string
  /** The bishop whose record the review concerns (PERSON and ASSIGNMENT reviews) */
  personId: string | null
}

async function resolveEntities(rows: RawReviewRow[]): Promise<Map<string, ResolvedEntity>> {
  const personIds = new Set<string>()
  const seeIds = new Set<string>()
  const assignmentIds = new Set<string>()

  for (const row of rows) {
    if (!row.entityId) continue
    if (row.entityType === 'PERSON') personIds.add(row.entityId)
    else if (row.entityType === 'SEE') seeIds.add(row.entityId)
    else assignmentIds.add(row.entityId)
  }

  const personSelect = { firstName: true, middleName: true, lastName: true, suffix: true } satisfies Prisma.PersonSelect
  const seeSelect = { name: true, seeType: true, namePrefixOverride: true } satisfies Prisma.SeeSelect

  const [persons, sees, assignments] = await Promise.all([
    personIds.size
      ? prisma.person.findMany({ where: { id: { in: Array.from(personIds) } }, select: { id: true, ...personSelect } })
      : Promise.resolve([]),
    seeIds.size
      ? prisma.see.findMany({ where: { id: { in: Array.from(seeIds) } }, select: { id: true, ...seeSelect } })
      : Promise.resolve([]),
    assignmentIds.size
      ? prisma.assignment.findMany({
          where: { id: { in: Array.from(assignmentIds) } },
          select: { id: true, personId: true, person: { select: personSelect }, see: { select: seeSelect } },
        })
      : Promise.resolve([]),
  ])

  const resolved = new Map<string, ResolvedEntity>()
  for (const p of persons) resolved.set(p.id, { name: formatName(p, { honorific: false }), href: `/admin/bishops/${p.id}`, personId: p.id })
  for (const s of sees) resolved.set(s.id, { name: formatSeeName(s.name, s.seeType, s.namePrefixOverride), href: `/admin/dioceses/${s.id}`, personId: null })
  for (const a of assignments) {
    const personName = formatName(a.person, { honorific: false })
    const seeName = formatSeeName(a.see.name, a.see.seeType, a.see.namePrefixOverride)
    resolved.set(a.id, { name: `${personName} — ${seeName}`, href: `/admin/bishops/${a.personId}`, personId: a.personId })
  }
  return resolved
}

export async function GET(req: NextRequest) {
  const { error } = await adminAuthCheck()
  if (error) return error

  try {
    const params = req.nextUrl.searchParams
    const statusParam = params.get('status')
    // 'status=ALL' opts out of the default PENDING filter entirely.
    const statusFilter = statusParam === 'ALL' ? undefined : parseEnumParam(statusParam, ReviewStatus, 'status') ?? 'PENDING'
    const reviewType = parseEnumParam(params.get('reviewType'), ReviewType, 'reviewType')
    const entityType = parseEnumParam(params.get('entityType'), ReviewEntityType, 'entityType')
    const confidence = parseEnumParam(params.get('confidence'), ReviewConfidence, 'confidence')
    const source = params.get('source') || undefined
    const batchId = params.get('batchId') || undefined
    const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get('pageSize') ?? String(DEFAULT_PAGE_SIZE), 10) || DEFAULT_PAGE_SIZE))

    const conditions: Prisma.Sql[] = []
    if (statusFilter) conditions.push(Prisma.sql`status = ${statusFilter}::"ReviewStatus"`)
    if (reviewType) conditions.push(Prisma.sql`review_type = ${reviewType}::"ReviewType"`)
    if (entityType) conditions.push(Prisma.sql`entity_type = ${entityType}::"ReviewEntityType"`)
    if (confidence) conditions.push(Prisma.sql`confidence = ${confidence}::"ReviewConfidence"`)
    if (source) conditions.push(Prisma.sql`source = ${source}`)
    if (batchId) conditions.push(Prisma.sql`batch_id = ${batchId}`)

    const whereClause = conditions.length > 0 ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty

    const [rows, totalRows, pendingCount] = await Promise.all([
      prisma.$queryRaw<RawReviewRow[]>`
        SELECT
          id, review_type AS "reviewType", entity_type AS "entityType", entity_id AS "entityId",
          field, current_value AS "currentValue", suggested_value AS "suggestedValue",
          suggested_data AS "suggestedData", source, source_url AS "sourceUrl", source_id AS "sourceId",
          confidence, agent_notes AS "agentNotes", batch_id AS "batchId", status,
          reviewer_notes AS "reviewerNotes", reviewed_at AS "reviewedAt",
          created_at AS "createdAt", updated_at AS "updatedAt"
        FROM data_review
        ${whereClause}
        ORDER BY CASE confidence WHEN 'HIGH' THEN 0 WHEN 'MEDIUM' THEN 1 ELSE 2 END, created_at DESC
        LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
      `,
      prisma.$queryRaw<{ count: bigint }[]>`SELECT COUNT(*) AS count FROM data_review ${whereClause}`,
      prisma.dataReview.count({ where: { status: 'PENDING' } }),
    ])

    const entities = await resolveEntities(rows)
    const reviews = rows.map((row) => {
      const entity = row.entityId ? entities.get(row.entityId) : undefined
      return { ...row, entityName: entity?.name ?? null, entityHref: entity?.href ?? null, entityPersonId: entity?.personId ?? null }
    })

    return NextResponse.json({
      reviews,
      total: Number(totalRows[0]?.count ?? 0),
      page,
      pageSize,
      pendingCount,
    })
  } catch (err) {
    return adminError(err instanceof Error ? err.message : 'Failed to list reviews', 400)
  }
}

export async function POST(req: NextRequest) {
  const { error } = await adminAuthCheck()
  if (error) return error

  try {
    const body = await req.json()

    const reviewType = requiredString(body.reviewType, 'reviewType') as ReviewType
    if (!Object.values(ReviewType).includes(reviewType)) throw new Error(`Invalid reviewType: ${reviewType}`)
    const entityType = requiredString(body.entityType, 'entityType') as ReviewEntityType
    if (!Object.values(ReviewEntityType).includes(entityType)) throw new Error(`Invalid entityType: ${entityType}`)
    const source = requiredString(body.source, 'source')
    const confidence = requiredString(body.confidence, 'confidence') as ReviewConfidence
    if (!Object.values(ReviewConfidence).includes(confidence)) throw new Error(`Invalid confidence: ${confidence}`)
    const agentNotes = requiredString(body.agentNotes, 'agentNotes')

    const entityId = typeof body.entityId === 'string' && body.entityId ? body.entityId : null
    const field = typeof body.field === 'string' && body.field ? body.field : null
    const suggestedValue = typeof body.suggestedValue === 'string' ? body.suggestedValue : null
    const suggestedData = body.suggestedData ?? null

    if (reviewType === 'FIELD_DISCREPANCY' || reviewType === 'MISSING_DATA') {
      if (!entityId) throw new Error('entityId is required for this reviewType')
      if (!field) throw new Error('field is required for this reviewType')
      if (suggestedValue === null) throw new Error('suggestedValue is required for this reviewType')
    } else if (reviewType === 'SUGGESTED_NEW_ENTITY') {
      if (entityId) throw new Error('entityId must not be set for SUGGESTED_NEW_ENTITY')
      if (!suggestedData) throw new Error('suggestedData is required for SUGGESTED_NEW_ENTITY')
    } else {
      // RELATIONSHIP_DISCREPANCY / DATA_INTEGRITY
      if (!entityId) throw new Error('entityId is required for this reviewType')
    }

    const review = await prisma.dataReview.create({
      data: {
        reviewType,
        entityType,
        entityId,
        field,
        currentValue: typeof body.currentValue === 'string' ? body.currentValue : null,
        suggestedValue,
        suggestedData,
        source,
        sourceUrl: typeof body.sourceUrl === 'string' && body.sourceUrl ? body.sourceUrl : null,
        sourceId: typeof body.sourceId === 'string' && body.sourceId ? body.sourceId : null,
        confidence,
        agentNotes,
        batchId: typeof body.batchId === 'string' && body.batchId ? body.batchId : null,
      },
    })

    return NextResponse.json(review, { status: 201 })
  } catch (err) {
    return adminError(err instanceof Error ? err.message : 'Failed to create review', 400)
  }
}
