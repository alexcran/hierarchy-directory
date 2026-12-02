import type { DataReview, Prisma } from '@prisma/client'
import prisma from '@/lib/prisma'
import { slugify, slugifyPerson } from '@/lib/utils/slugify'
import { recomputeElevatedByPope } from './elevatedByPope'
import { getFieldKind, coerceFieldValue, PERSON_FIELDS, SEE_FIELDS, ASSIGNMENT_FIELDS, type FieldKind } from './dataReviewFields'

async function defaultRiteId(): Promise<string> {
  const latinRite = await prisma.rite.findFirst({ where: { type: 'latin' }, select: { id: true } })
  if (!latinRite) throw new Error('Default (Latin) rite not found')
  return latinRite.id
}

async function uniquePersonSlug(firstName: string, middleName: string | null, lastName: string): Promise<string> {
  const base = slugifyPerson(firstName, middleName, lastName) || 'person'
  let slug = base
  let n = 2
  while (await prisma.person.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${base}-${n++}`
  }
  return slug
}

async function uniqueSeeSlug(name: string): Promise<string> {
  const base = slugify(name) || 'see'
  let slug = base
  let n = 2
  while (await prisma.see.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${base}-${n++}`
  }
  return slug
}

/** Picks only allowlisted fields out of an arbitrary suggestedData JSON blob, coercing each. */
function pickAllowedFields(
  fields: Record<string, FieldKind>,
  data: Record<string, unknown>,
): Record<string, unknown> {
  const picked: Record<string, unknown> = {}
  for (const [field, kind] of Object.entries(fields)) {
    if (!(field in data)) continue
    const raw = data[field]
    const rawStr = raw === null || raw === undefined ? null : String(raw)
    try {
      picked[field] = coerceFieldValue(kind, rawStr)
    } catch {
      // Skip fields that fail to coerce rather than aborting the whole create —
      // required fields are checked explicitly by each create* function below.
    }
  }
  return picked
}

async function createSuggestedPerson(data: Record<string, unknown>): Promise<string> {
  const firstName = typeof data.firstName === 'string' ? data.firstName.trim() : ''
  const lastName = typeof data.lastName === 'string' ? data.lastName.trim() : ''
  if (!firstName || !lastName) throw new Error('suggestedData.firstName and lastName are required')

  const fields = pickAllowedFields(PERSON_FIELDS, data)
  const middleName = (fields.middleName as string | null) ?? null
  const riteId = typeof data.riteId === 'string' && data.riteId ? data.riteId : await defaultRiteId()

  const person = await prisma.person.create({
    data: {
      ...fields,
      firstName,
      lastName,
      riteId,
      slug: await uniquePersonSlug(firstName, middleName, lastName),
      scope: 'REFERENCE',
      verificationStatus: 'UNVERIFIED',
    } as Prisma.PersonUncheckedCreateInput,
  })
  return person.id
}

async function createSuggestedSee(data: Record<string, unknown>): Promise<string> {
  const name = typeof data.name === 'string' ? data.name.trim() : ''
  const seeTypeRaw = typeof data.seeType === 'string' ? data.seeType : ''
  if (!name) throw new Error('suggestedData.name is required')

  const fields = pickAllowedFields(SEE_FIELDS, data)
  const seeType = (fields.seeType as string | undefined) ?? seeTypeRaw
  if (!seeType) throw new Error('suggestedData.seeType is required')
  const riteId = typeof data.riteId === 'string' && data.riteId ? data.riteId : await defaultRiteId()

  const see = await prisma.see.create({
    data: {
      ...fields,
      name,
      seeType: seeType as Prisma.SeeUncheckedCreateInput['seeType'],
      riteId,
      slug: await uniqueSeeSlug(name),
      scope: 'REFERENCE',
      verificationStatus: 'UNVERIFIED',
    } as Prisma.SeeUncheckedCreateInput,
  })
  return see.id
}

async function createSuggestedAssignment(data: Record<string, unknown>): Promise<string> {
  const personId = typeof data.personId === 'string' ? data.personId : ''
  const seeId = typeof data.seeId === 'string' ? data.seeId : ''
  const role = typeof data.role === 'string' ? data.role : ''
  const startDate = typeof data.startDate === 'string' ? data.startDate : ''
  const startReason = typeof data.startReason === 'string' ? data.startReason : ''
  if (!personId || !seeId || !role || !startDate || !startReason) {
    throw new Error('suggestedData.personId, seeId, role, startDate, and startReason are required')
  }

  const fields = pickAllowedFields(ASSIGNMENT_FIELDS, data)

  const assignment = await prisma.assignment.create({
    data: {
      ...fields,
      personId,
      seeId,
      role,
      startDate: new Date(startDate),
      startReason,
      isCurrent: (fields.isCurrent as boolean | undefined) ?? true,
    } as Prisma.AssignmentUncheckedCreateInput,
  })
  await recomputeElevatedByPope(personId)
  return assignment.id
}

export interface ApplyResult {
  /** Fields to persist on the DataReview row itself (status, reviewedAt, entityId if a new entity was created). */
  reviewUpdate: Prisma.DataReviewUpdateInput
}

/**
 * Computes the side effects of transitioning a review to a new status — auto-applying
 * FIELD_DISCREPANCY/MISSING_DATA corrections and SUGGESTED_NEW_ENTITY creates per the
 * DataReview spec. Throws on invalid/unmappable input; callers surface that as a 400.
 */
export async function applyReviewApproval(
  review: DataReview,
  status: 'APPROVED' | 'REJECTED' | 'DEFERRED',
  reviewerNotes: string | null,
): Promise<ApplyResult> {
  const reviewUpdate: Prisma.DataReviewUpdateInput = {
    status,
    reviewerNotes,
    reviewedAt: new Date(),
  }

  if (status !== 'APPROVED') {
    return { reviewUpdate }
  }

  switch (review.reviewType) {
    case 'FIELD_DISCREPANCY':
    case 'MISSING_DATA': {
      if (!review.entityId || !review.field) {
        throw new Error('Review is missing entityId or field and cannot be auto-applied')
      }
      const kind = getFieldKind(review.entityType, review.field)
      if (!kind) {
        throw new Error(`Field "${review.field}" is not eligible for auto-apply on ${review.entityType} — edit the record manually`)
      }
      const value = coerceFieldValue(kind, review.suggestedValue)

      if (review.entityType === 'PERSON') {
        await prisma.person.update({
          where: { id: review.entityId },
          data: { [review.field]: value, verificationStatus: 'PARTIALLY_VERIFIED' } as Prisma.PersonUpdateInput,
        })
      } else if (review.entityType === 'SEE') {
        await prisma.see.update({
          where: { id: review.entityId },
          data: { [review.field]: value, verificationStatus: 'PARTIALLY_VERIFIED' } as Prisma.SeeUpdateInput,
        })
      } else {
        // Assignment has no verificationStatus field.
        const updated = await prisma.assignment.update({
          where: { id: review.entityId },
          data: { [review.field]: value } as Prisma.AssignmentUpdateInput,
        })
        await recomputeElevatedByPope(updated.personId)
      }
      return { reviewUpdate }
    }

    case 'SUGGESTED_NEW_ENTITY': {
      if (!review.suggestedData || typeof review.suggestedData !== 'object') {
        throw new Error('Review is missing suggestedData and cannot be auto-applied')
      }
      const data = review.suggestedData as Record<string, unknown>
      let newEntityId: string
      if (review.entityType === 'PERSON') newEntityId = await createSuggestedPerson(data)
      else if (review.entityType === 'SEE') newEntityId = await createSuggestedSee(data)
      else newEntityId = await createSuggestedAssignment(data)

      return { reviewUpdate: { ...reviewUpdate, entityId: newEntityId } }
    }

    case 'RELATIONSHIP_DISCREPANCY':
    case 'DATA_INTEGRITY':
      // Requires manual intervention — just record the approval.
      return { reviewUpdate }
  }
}
