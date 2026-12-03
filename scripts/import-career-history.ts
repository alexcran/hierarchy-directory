/**
 * Compares every bishop's assignments with his Catholic-Hierarchy page and
 * files one review per bishop (source "catholic-hierarchy", sourceId
 * "career-history") whose proposed fix adds missing posts — Vatican offices,
 * nunciatures, foreign sees (as Reference sees) — attaches titular sees, and
 * corrects dates/end reasons. Nothing changes until a review is approved.
 *
 * Also records each matched US see's Catholic-Hierarchy code (See.catholicHierarchyId),
 * which makes later matching exact.
 *
 * Skips bishops that already have a career-history review unless --force.
 * Polite: one Catholic-Hierarchy page per second.
 *
 * Usage: npx tsx scripts/import-career-history.ts [--dry-run] [--force] [--limit N] [--person <lastName>]
 */

import './load-env'
import type { Prisma } from '@prisma/client'
import prisma from '@/lib/prisma'
import { researchCareer } from '@/lib/research/career'
import { fetchChRecord, chBishopUrl } from '@/lib/research/sources'
import { CAREER_HISTORY_CHECK } from '@/lib/research/types'

const arg = (name: string) => {
  const i = process.argv.indexOf(name)
  return i >= 0 ? process.argv[i + 1] : undefined
}
const dryRun = process.argv.includes('--dry-run')
const force = process.argv.includes('--force')
const limit = arg('--limit') ? Number(arg('--limit')) : Infinity
const personFilter = arg('--person')
const DELAY_MS = 1000

async function main() {
  const existing = new Set(
    (await prisma.dataReview.findMany({ where: { sourceId: CAREER_HISTORY_CHECK }, select: { entityId: true } }))
      .map(r => r.entityId),
  )
  const people = (await prisma.person.findMany({
    where: {
      catholicHierarchyId: { not: null },
      ...(personFilter ? { lastName: { equals: personFilter, mode: 'insensitive' as const } } : {}),
    },
    select: { id: true, firstName: true, lastName: true, catholicHierarchyId: true },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
  })).filter(p => force || !existing.has(p.id)).slice(0, limit)

  console.log(`Checking ${people.length} bishop(s) against Catholic-Hierarchy${dryRun ? ' (dry run)' : ''}…`)
  const tally = { filed: 0, clean: 0, failed: 0, seeCodes: 0, creates: 0, updates: 0 }

  for (const [i, p] of people.entries()) {
    const tag = `[${i + 1}/${people.length}] ${p.firstName} ${p.lastName}`
    try {
      const ch = await fetchChRecord(p.catholicHierarchyId!)
      const { research, seeCodes } = await researchCareer(p.id, ch)

      if (!dryRun) {
        for (const { seeId, code } of seeCodes) {
          // Skip if another see already holds this code (unique) — matching stays name-based for it.
          const taken = await prisma.see.findUnique({ where: { catholicHierarchyId: code }, select: { id: true } })
          if (!taken) {
            await prisma.see.updateMany({ where: { id: seeId, catholicHierarchyId: null }, data: { catholicHierarchyId: code } })
            tally.seeCodes++
          }
        }
      }

      const hasFinding = !!research.fix || /Not on Catholic-Hierarchy|Couldn't match|still lists/.test(research.summary)
      if (!hasFinding) {
        tally.clean++
        if (i % 25 === 0) console.log(`${tag}: matches`)
      } else {
        tally.filed++
        tally.creates += research.fix?.creates.length ?? 0
        tally.updates += research.fix?.updates.length ?? 0
        console.log(`${tag} [${research.confidence}]: ${research.summary.slice(0, 200)}`)
        if (!dryRun) {
          if (force) {
            await prisma.dataReview.deleteMany({ where: { entityId: p.id, sourceId: CAREER_HISTORY_CHECK, status: { in: ['PENDING', 'DEFERRED'] } } })
          }
          await prisma.dataReview.create({
            data: {
              reviewType: 'RELATIONSHIP_DISCREPANCY',
              entityType: 'PERSON',
              entityId: p.id,
              source: 'catholic-hierarchy',
              sourceUrl: chBishopUrl(p.catholicHierarchyId!),
              sourceId: CAREER_HISTORY_CHECK,
              confidence: research.confidence,
              agentNotes: 'Career history compared with Catholic-Hierarchy: posts missing from our record, titular sees, and dates or end reasons that disagree.',
              suggestedData: { research } as unknown as Prisma.InputJsonValue,
            },
          })
        }
      }
    } catch (err) {
      tally.failed++
      console.log(`${tag}: FAILED ${err instanceof Error ? err.message : err}`)
    }
    if (i < people.length - 1) await new Promise(r => setTimeout(r, DELAY_MS))
  }

  console.log(`\nReviews ${dryRun ? 'that would be ' : ''}filed: ${tally.filed} (${tally.creates} posts to add, ${tally.updates} field changes); matching already: ${tally.clean}; failed: ${tally.failed}; see codes recorded: ${tally.seeCodes}`)
}

main().finally(() => prisma.$disconnect())
