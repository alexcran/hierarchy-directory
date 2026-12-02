import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { adminAuthCheck } from '@/lib/admin-auth'
import { createSupabaseAdminClient } from '@/lib/supabase-admin'
import { slugify, slugifyPerson } from '@/lib/utils/slugify'
import { isSeeTypeLike } from '@/lib/utils/seeTypes'
import { recomputeElevatedByPope } from '@/lib/admin/elevatedByPope'

export const dynamic = 'force-dynamic'

const PORTRAIT_BUCKET = 'portraits'
const COAT_BUCKET = 'coat-of-arms'

type SaveAssignment = {
  role?: string
  matchedSeeId?: string | null
  startDate?: string
  endDate?: string
}

function clean(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function date(value: unknown): Date | null {
  const raw = clean(value)
  return raw ? new Date(raw) : null
}

async function uniqueSlug(base: string, model: 'person' | 'see') {
  const fallback = model === 'person' ? 'person' : 'see'
  const root = slugify(base) || fallback
  let slug = root
  let n = 2
  while (model === 'person'
    ? await prisma.person.findUnique({ where: { slug }, select: { id: true } })
    : await prisma.see.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${root}-${n++}`
  }
  return slug
}

async function uploadRemoteImage(url: string, bucket: string, objectName: string, accepted: string[]) {
  if (!url) return null
  const res = await fetch(url, { headers: { 'User-Agent': 'hierarchy-directory-admin-import/1.0' } })
  if (!res.ok) return null
  const contentType = res.headers.get('content-type')?.split(';')[0] ?? ''
  if (!accepted.includes(contentType)) return null
  const ext = contentType === 'image/png'
    ? 'png'
    : contentType === 'image/svg+xml'
      ? 'svg'
      : contentType === 'image/webp'
        ? 'webp'
        : 'jpg'
  const path = `${objectName}.${ext}`
  const supabase = createSupabaseAdminClient()
  const { error } = await supabase.storage.from(bucket).upload(path, Buffer.from(await res.arrayBuffer()), {
    upsert: true,
    contentType,
  })
  if (error) return null
  const { data } = supabase.storage.from(bucket).getPublicUrl(path)
  return data.publicUrl
}

export async function POST(req: NextRequest) {
  const { error } = await adminAuthCheck()
  if (error) return error

  try {
    const body = await req.json()
    const kind = body.kind === 'diocese' ? 'diocese' : 'bishop'
    return kind === 'bishop' ? saveBishop(body) : saveDiocese(body)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Import save failed' },
      { status: 400 },
    )
  }
}

async function saveBishop(body: Record<string, unknown>) {
  const fields = (body.fields ?? {}) as Record<string, unknown>
  const qid = clean(fields.wikidataId) ?? clean(body.qid)
  const firstName = clean(fields.firstName)
  const lastName = clean(fields.lastName)
  if (!qid || !firstName || !lastName) throw new Error('First name, last name, and Wikidata ID are required.')

  const latinRite = await prisma.rite.findFirst({ where: { type: 'latin' }, select: { id: true } })
  if (!latinRite) throw new Error('Default Latin rite not found.')

  const existing = await prisma.person.findUnique({ where: { wikidataId: qid } })
  const baseData = {
    firstName,
    middleName: clean(fields.middleName),
    lastName,
    suffix: clean(fields.suffix),
    religiousOrderId: clean(fields.religiousOrderId),
    dateOfBirth: date(fields.dateOfBirth),
    dateOfDeath: date(fields.dateOfDeath),
    placeOfBirth: clean(fields.placeOfBirth),
    nationality: clean(fields.nationality),
    catholicHierarchyId: clean(fields.catholicHierarchyId),
    wikipediaUrl: clean(fields.wikipediaUrl),
    wikidataId: qid,
  }

  const person = existing
    ? await prisma.person.update({
        where: { id: existing.id },
        data: {
          firstName: existing.firstName || baseData.firstName,
          middleName: existing.middleName || baseData.middleName,
          lastName: existing.lastName || baseData.lastName,
          suffix: existing.suffix || baseData.suffix,
          religiousOrderId: existing.religiousOrderId || baseData.religiousOrderId,
          dateOfBirth: existing.dateOfBirth || baseData.dateOfBirth,
          dateOfDeath: existing.dateOfDeath || baseData.dateOfDeath,
          placeOfBirth: existing.placeOfBirth || baseData.placeOfBirth,
          nationality: existing.nationality || baseData.nationality,
          catholicHierarchyId: existing.catholicHierarchyId || baseData.catholicHierarchyId,
          wikipediaUrl: existing.wikipediaUrl || baseData.wikipediaUrl,
        },
      })
    : await prisma.person.create({
        data: {
          ...baseData,
          slug: await uniqueSlug(slugifyPerson(firstName, clean(fields.middleName), lastName), 'person'),
          riteId: latinRite.id,
        },
      })

  const education = clean(fields.education)
  if (education) {
    const existingEducation = await prisma.education.count({ where: { personId: person.id } })
    if (existingEducation === 0) {
      await prisma.education.createMany({
        data: education.split(',').map((institution, ordinal) => ({
          personId: person.id,
          institution: institution.trim(),
          ordinal,
        })).filter(row => row.institution),
      })
    }
  }

  const priestOrdDate = date(fields.priestOrdDate)
  if (priestOrdDate) {
    await prisma.priesthoodOrdination.upsert({
      where: { personId: person.id },
      create: { personId: person.id, date: priestOrdDate },
      update: {},
    })
  }

  const episcopalConsDate = date(fields.episcopalConsDate)
  if (episcopalConsDate) {
    const existingConsecration = await prisma.episcopalConsecration.findFirst({ where: { personId: person.id } })
    if (!existingConsecration) {
      await prisma.episcopalConsecration.create({ data: { personId: person.id, date: episcopalConsDate } })
    }
  }

  const assignments = Array.isArray(body.assignments) ? body.assignments as SaveAssignment[] : []
  for (const assignment of assignments) {
    if (!assignment.matchedSeeId || !assignment.startDate) continue
    const duplicate = await prisma.assignment.findFirst({
      where: {
        personId: person.id,
        seeId: assignment.matchedSeeId,
        startDate: new Date(assignment.startDate),
      },
      select: { id: true },
    })
    if (!duplicate) {
      await prisma.assignment.create({
        data: {
          personId: person.id,
          seeId: assignment.matchedSeeId,
          role: clean(assignment.role) ?? 'bishop',
          startDate: new Date(assignment.startDate),
          endDate: assignment.endDate ? new Date(assignment.endDate) : null,
          startReason: 'appointed',
          endReason: assignment.endDate ? 'ended' : null,
          isCurrent: !assignment.endDate,
        },
      })
    }
  }
  await recomputeElevatedByPope(person.id)

  if (body.importImage && clean(body.imageUrl) && !person.portraitUrl) {
    const portraitUrl = await uploadRemoteImage(clean(body.imageUrl) ?? '', PORTRAIT_BUCKET, person.id, ['image/jpeg', 'image/png'])
    if (portraitUrl) {
      await prisma.person.update({ where: { id: person.id }, data: { portraitUrl } })
    }
  }

  return NextResponse.json({ id: person.id, redirectUrl: `/admin/bishops/${person.id}` })
}

async function saveDiocese(body: Record<string, unknown>) {
  const fields = (body.fields ?? {}) as Record<string, unknown>
  const qid = clean(fields.wikidataId) ?? clean(body.qid)
  const name = clean(fields.name)
  const seeType = clean(fields.seeType)
  const riteId = clean(fields.riteId)
  if (!qid || !name || !seeType || !riteId) throw new Error('Name, see type, rite, and Wikidata ID are required.')
  if (!isSeeTypeLike(seeType)) throw new Error(`Invalid see type: ${seeType}`)

  const existing = await prisma.see.findUnique({ where: { wikidataId: qid } })
  const baseData = {
    name,
    seeType,
    riteId,
    countryId: clean(fields.countryId),
    stateRegion: clean(fields.stateRegion),
    dateErected: date(fields.dateErected),
    metropolitanSeeId: clean(fields.metropolitanSeeId),
    wikidataId: qid,
  }

  const see = existing
    ? await prisma.see.update({
        where: { id: existing.id },
        data: {
          name: existing.name || baseData.name,
          seeType: existing.seeType || baseData.seeType,
          riteId: existing.riteId || baseData.riteId,
          countryId: existing.countryId || baseData.countryId,
          stateRegion: existing.stateRegion || baseData.stateRegion,
          dateErected: existing.dateErected || baseData.dateErected,
          metropolitanSeeId: existing.metropolitanSeeId || baseData.metropolitanSeeId,
        },
      })
    : await prisma.see.create({
        data: {
          ...baseData,
          slug: await uniqueSlug(name, 'see'),
          isMetropolitan: seeType === 'ARCHDIOCESE',
        },
      })

  if (body.importImage && clean(body.imageUrl) && !see.coatOfArmsUrl) {
    const coatOfArmsUrl = await uploadRemoteImage(clean(body.imageUrl) ?? '', COAT_BUCKET, see.id, ['image/jpeg', 'image/png', 'image/svg+xml', 'image/webp'])
    if (coatOfArmsUrl) {
      await prisma.see.update({ where: { id: see.id }, data: { coatOfArmsUrl } })
    }
  }

  return NextResponse.json({ id: see.id, redirectUrl: `/admin/dioceses/${see.id}` })
}
