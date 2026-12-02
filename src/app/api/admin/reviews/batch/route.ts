import { NextRequest, NextResponse } from 'next/server'
import { ReviewStatus, type ReviewEntityType, type DataReview } from '@prisma/client'
import prisma from '@/lib/prisma'
import { adminAuthCheck } from '@/lib/admin-auth'
import { adminError, requiredString } from '@/lib/admin/validators'
import { applyReviewApproval } from '@/lib/admin/reviewApply'

// SEE before PERSON before ASSIGNMENT: the common case where a batch includes a new
// See and an Assignment referencing an already-existing (or by-then-created) seeId.
// See the Part 2 plan for why a full dependency-graph resolver is out of scope.
const ENTITY_TYPE_ORDER: Record<ReviewEntityType, number> = { SEE: 0, PERSON: 1, ASSIGNMENT: 2 }

export async function PATCH(req: NextRequest) {
  const { error } = await adminAuthCheck()
  if (error) return error

  try {
    const body = await req.json()
    const batchId = requiredString(body.batchId, 'batchId')
    const status = body.status as ReviewStatus
    if (!Object.values(ReviewStatus).includes(status)) {
      throw new Error(`Invalid status: ${body.status}`)
    }
    if (status === 'PENDING') throw new Error('Cannot batch-transition reviews back to PENDING')
    const reviewerNotes = typeof body.reviewerNotes === 'string' && body.reviewerNotes ? body.reviewerNotes : null

    // Only undecided items: re-approving an already-applied review would re-apply it,
    // and an approve-all must not override items the reviewer individually rejected.
    const reviews = await prisma.dataReview.findMany({ where: { batchId, status: { in: ['PENDING', 'DEFERRED'] } } })
    if (reviews.length === 0) return adminError('No undecided reviews found for that batchId', 404)

    const ordered = [...reviews].sort((a, b) => ENTITY_TYPE_ORDER[a.entityType] - ENTITY_TYPE_ORDER[b.entityType])

    const applied: string[] = []
    const failed: { id: string; error: string }[] = []

    for (const review of ordered as DataReview[]) {
      try {
        const { reviewUpdate } = await applyReviewApproval(review, status, reviewerNotes)
        await prisma.dataReview.update({ where: { id: review.id }, data: reviewUpdate })
        applied.push(review.id)
      } catch (err) {
        failed.push({ id: review.id, error: err instanceof Error ? err.message : 'Failed to apply' })
      }
    }

    return NextResponse.json({ applied, failed })
  } catch (err) {
    return adminError(err instanceof Error ? err.message : 'Failed to batch-update reviews', 400)
  }
}
