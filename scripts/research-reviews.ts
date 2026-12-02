/**
 * Pre-researches pending bishop/assignment reviews against Catholic-Hierarchy
 * and Wikidata, storing each proposed fix on the review (the same thing the
 * "Research this" button in the review panel does, for the whole queue).
 *
 * Skips reviews that already have research unless --force. Polite: one
 * bishop per second.
 *
 * Usage: npx tsx scripts/research-reviews.ts [--force] [--limit N]
 */

import './load-env'
import type { Prisma } from '@prisma/client'
import prisma from '@/lib/prisma'
import { researchReview } from '@/lib/research/research'
import { getResearch } from '@/lib/research/types'

const force = process.argv.includes('--force')
const limitArg = process.argv.indexOf('--limit')
const limit = limitArg >= 0 ? Number(process.argv[limitArg + 1]) : Infinity
const DELAY_MS = 1000

async function main() {
  const reviews = (await prisma.dataReview.findMany({
    where: {
      status: { in: ['PENDING', 'DEFERRED'] },
      reviewType: { in: ['DATA_INTEGRITY', 'RELATIONSHIP_DISCREPANCY'] },
      entityType: { in: ['PERSON', 'ASSIGNMENT'] },
    },
    orderBy: { createdAt: 'asc' },
  })).filter(r => force || !getResearch(r.suggestedData)).slice(0, limit)

  console.log(`Researching ${reviews.length} review(s)…`)
  const tally: Record<string, number> = { fix: 0, noFix: 0, failed: 0 }

  for (const [i, review] of reviews.entries()) {
    try {
      const research = await researchReview(review)
      await prisma.dataReview.update({
        where: { id: review.id },
        data: { suggestedData: { research } as unknown as Prisma.InputJsonValue },
      })
      tally[research.fix ? 'fix' : 'noFix']++
      console.log(`[${i + 1}/${reviews.length}] ${research.fix ? 'FIX' : '   '} ${research.confidence.padEnd(6)} ${research.summary}`)
    } catch (err) {
      tally.failed++
      console.log(`[${i + 1}/${reviews.length}] FAILED ${review.id}: ${err instanceof Error ? err.message : err}`)
    }
    if (i < reviews.length - 1) await new Promise(r => setTimeout(r, DELAY_MS))
  }

  console.log(`\nFix proposed: ${tally.fix}, no fix: ${tally.noFix}, failed: ${tally.failed}`)
}

main().finally(() => prisma.$disconnect())
