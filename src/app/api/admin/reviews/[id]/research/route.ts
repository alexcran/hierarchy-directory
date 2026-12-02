import { NextRequest, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import prisma from '@/lib/prisma'
import { adminAuthCheck } from '@/lib/admin-auth'
import { adminError } from '@/lib/admin/validators'
import { researchReview } from '@/lib/research/research'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

/** Looks the review's bishop up on Catholic-Hierarchy and Wikidata and stores a proposed fix on the review. */
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await adminAuthCheck()
  if (error) return error

  try {
    const review = await prisma.dataReview.findUnique({ where: { id: params.id } })
    if (!review) return adminError('Review not found', 404)
    if (review.status === 'APPROVED') return adminError('This review is already approved', 400)

    const research = await researchReview(review)
    await prisma.dataReview.update({
      where: { id: review.id },
      data: { suggestedData: { research } as unknown as Prisma.InputJsonValue },
    })
    return NextResponse.json({ research })
  } catch (err) {
    return adminError(err instanceof Error ? err.message : 'Research failed', 400)
  }
}
