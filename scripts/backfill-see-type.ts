/**
 * One-off backfill for the seeType enum migration
 * (20260720120000_data_review_and_see_classification).
 *
 * The migration's CASE mapping converts every See's existing lowercase
 * seeType string to the new SeeType enum, but a couple of real-world
 * jurisdictions don't follow the generic "[type] of [place]" naming pattern
 * and need to be reclassified/renamed by name (never by hardcoded ID):
 *
 *   - The Archdiocese for the Military Services, USA is stored today as
 *     seeType='archdiocese' (now ARCHDIOCESE), name="Military Services, USA",
 *     namePrefixOverride="for the". Per the new title-generation rules,
 *     MILITARY_ORDINARIATE sees store their full institutional name directly
 *     (no computed prefix), so this row's `name` is rewritten to the full
 *     name and `namePrefixOverride` is cleared.
 *   - The Personal Ordinariate of the Chair of Saint Peter doesn't exist as
 *     a See record yet — this is a documented no-op today.
 *
 * Deliberately does NOT reclassify based on `isMetropolitan`: research
 * before this migration found "Samoa-Pago Pago" flagged isMetropolitan=true
 * with seeType='diocese' and zero suffragans, which looks like a pre-existing
 * data bug (that diocese is exempt/immediately subject to the Holy See in
 * reality, not a metropolitan see). Blindly promoting every metropolitan See
 * to ARCHDIOCESE would launder that bug into the new enum. Left as-is for
 * the Data Review system to flag later.
 *
 * Usage: npx tsx scripts/backfill-see-type.ts
 */

import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'

const adapter = new PrismaPg(process.env.DATABASE_URL!)
const prisma = new PrismaClient({ adapter })

async function backfillMilitaryOrdinariate() {
  const rows = await prisma.see.findMany({
    where: { name: { contains: 'Military Services', mode: 'insensitive' } },
    select: { id: true, name: true, seeType: true, namePrefixOverride: true },
  })

  if (rows.length === 0) {
    console.log('Military Ordinariate: no matching See found (0 rows) — nothing to do.')
    return
  }

  for (const row of rows) {
    const fullName = row.namePrefixOverride
      ? `Archdiocese ${row.namePrefixOverride} ${row.name}`
      : row.name

    await prisma.see.update({
      where: { id: row.id },
      data: {
        seeType: 'MILITARY_ORDINARIATE',
        name: fullName,
        namePrefixOverride: null,
      },
    })

    console.log(
      `Military Ordinariate: "${row.name}" (${row.seeType}) -> seeType=MILITARY_ORDINARIATE, name="${fullName}", namePrefixOverride=null`,
    )
  }
}

async function backfillPersonalOrdinariate() {
  const rows = await prisma.see.findMany({
    where: {
      OR: [
        { name: { contains: 'Personal Ordinariate', mode: 'insensitive' } },
        { name: { contains: 'Chair of Saint Peter', mode: 'insensitive' } },
        { name: { contains: 'Chair of St. Peter', mode: 'insensitive' } },
      ],
    },
    select: { id: true, name: true, seeType: true },
  })

  if (rows.length === 0) {
    console.log('Personal Ordinariate: no matching See found (0 rows) — nothing to do.')
    return
  }

  for (const row of rows) {
    await prisma.see.update({
      where: { id: row.id },
      data: { seeType: 'PERSONAL_ORDINARIATE' },
    })
    console.log(`Personal Ordinariate: "${row.name}" (${row.seeType}) -> seeType=PERSONAL_ORDINARIATE`)
  }
}

async function main() {
  await backfillMilitaryOrdinariate()
  await backfillPersonalOrdinariate()
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
