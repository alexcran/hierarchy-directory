import { NextRequest, NextResponse } from 'next/server'
import { ReviewStatus } from '@prisma/client'
import prisma from '@/lib/prisma'
import { adminAuthCheck } from '@/lib/admin-auth'
import { adminError } from '@/lib/admin/validators'
import { applyReviewApproval } from '@/lib/admin/reviewApply'

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await adminAuthCheck()
  if (error) return error

  try {
    const body = await req.json()
    const status = body.status as ReviewStatus
    if (!Object.values(ReviewStatus).includes(status)) {
      throw new Error(`Invalid status: ${body.status}`)
    }
    const reviewerNotes = typeof body.reviewerNotes === 'string' && body.reviewerNotes ? body.reviewerNotes : null

    const review = await prisma.dataReview.findUnique({ where: { id: params.id } })
    if (!review) return adminError('Review not found', 404)

    if (status === 'PENDING') {
      // No-op transition — nothing to apply, nothing to record as reviewed.
      return NextResponse.json(review)
    }

    const { reviewUpdate } = await applyReviewApproval(review, status, reviewerNotes, body.fix)

    const updated = await prisma.dataReview.update({
      where: { id: params.id },
      data: reviewUpdate,
    })

    return NextResponse.json(updated)
  } catch (err) {
    return adminError(err instanceof Error ? err.message : 'Failed to update review', 400)
  }
}
