import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { POPE_NAMES } from '@/lib/utils/papalReigns'

export const dynamic = 'force-dynamic'

export async function GET() {
  const [rawRites, dioceses, provinces, popeRows] = await Promise.all([
    prisma.rite.findMany({
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, type: true },
    }),
    prisma.see.findMany({
      where: { dateSuppressed: null, scope: 'COVERED' },
      orderBy: [{ stateRegion: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, seeType: true, namePrefixOverride: true, stateRegion: true },
    }),
    prisma.see.findMany({
      where: { isMetropolitan: true, dateSuppressed: null, rite: { name: 'Latin' } },
      orderBy: [{ stateRegion: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, seeType: true, namePrefixOverride: true, stateRegion: true },
    }),
    prisma.person.findMany({
      where: { elevatedByPope: { not: null } },
      distinct: ['elevatedByPope'],
      select: { elevatedByPope: true },
    }),
  ])
  const rites = rawRites.map(rite => ({ ...rite, type: rite.type.toLowerCase() }))
  // Only popes who actually elevated someone in the directory, most recent first
  const present = new Set(popeRows.map(r => r.elevatedByPope))
  const appointmentPopes = POPE_NAMES.filter(name => present.has(name)).reverse()

  return NextResponse.json({ rites, dioceses, provinces, appointmentPopes })
}
