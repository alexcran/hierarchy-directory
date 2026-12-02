/**
 * Backfills Person.elevatedByPope (migration 20261201120000_add_elevated_by_pope)
 * from each person's earliest episcopal appointment — the earliest Assignment
 * by startDate among EPISCOPAL_APPOINTMENT_ROLES. Uses that assignment's
 * appointingPope when set by hand, otherwise the pope reigning on its start date.
 *
 * Safe to re-run; the admin API keeps the value current afterwards via
 * recomputeElevatedByPope().
 *
 * Usage: npx tsx scripts/backfill-elevated-by-pope.ts [--dry-run]
 */

import './load-env'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { EPISCOPAL_APPOINTMENT_ROLES } from '../src/lib/utils/roles'
import { elevatedByPopeFor } from '../src/lib/utils/papalReigns'

const adapter = new PrismaPg(process.env.DATABASE_URL!)
const prisma = new PrismaClient({ adapter })
const dryRun = process.argv.includes('--dry-run')

async function main() {
  const people = await prisma.person.findMany({
    select: {
      id: true,
      firstName: true,
      lastName: true,
      elevatedByPope: true,
      assignments: {
        where: { role: { in: EPISCOPAL_APPOINTMENT_ROLES } },
        orderBy: { startDate: 'asc' },
        take: 1,
        select: { appointingPope: true, startDate: true, startReason: true, role: true },
      },
    },
  })

  const tally = new Map<string, number>()
  const unresolved: string[] = []
  const changes: { id: string; value: string | null }[] = []

  for (const p of people) {
    const first = p.assignments[0]
    const value = elevatedByPopeFor(first)
    if (!value) {
      unresolved.push(`${p.firstName} ${p.lastName}${first ? ` (first episcopal start ${first.startDate.toISOString().slice(0, 10)})` : ' (no episcopal assignment)'}`)
    }
    tally.set(value ?? '(none)', (tally.get(value ?? '(none)') ?? 0) + 1)
    if (p.elevatedByPope !== value) changes.push({ id: p.id, value })
  }

  console.log(`People: ${people.length}, changes: ${changes.length}${dryRun ? ' (dry run)' : ''}`)
  for (const [pope, n] of Array.from(tally.entries()).sort((a, b) => b[1] - a[1])) console.log(`  ${pope}: ${n}`)
  if (unresolved.length) {
    console.log(`Unresolved (${unresolved.length}):`)
    for (const line of unresolved) console.log(`  ${line}`)
  }

  if (dryRun) return
  const BATCH = 100
  for (let i = 0; i < changes.length; i += BATCH) {
    await prisma.$transaction(
      changes.slice(i, i + BATCH).map(c =>
        prisma.person.update({ where: { id: c.id }, data: { elevatedByPope: c.value } }),
      ),
    )
  }
  console.log('Done.')
}

main().finally(() => prisma.$disconnect())
