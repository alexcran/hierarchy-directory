import { NextRequest, NextResponse } from 'next/server'
import { VerificationStatus, EntityScope } from '@prisma/client'
import prisma from '@/lib/prisma'
import { adminAuthCheck } from '@/lib/admin-auth'
import { adminError, optionalDateUpdate, optionalStringUpdate } from '@/lib/admin/validators'
import { getBishopEditData } from '@/lib/admin/bishopEditData'

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await adminAuthCheck()
  if (error) return error

  const data = await getBishopEditData(params.id)
  if (!data) return adminError('Bishop not found', 404)
  return NextResponse.json(data)
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { error } = await adminAuthCheck()
  if (error) return error

  const body = await req.json()

  if ('verificationStatus' in body && !Object.values(VerificationStatus).includes(body.verificationStatus)) {
    return adminError(`Invalid verificationStatus: ${body.verificationStatus}`)
  }
  if ('scope' in body && !Object.values(EntityScope).includes(body.scope)) {
    return adminError(`Invalid scope: ${body.scope}`)
  }

  const person = await prisma.person.update({
    where: { id: params.id },
    data: {
      firstName:           typeof body.firstName === 'string' ? body.firstName.trim() : undefined,
      middleName:          optionalStringUpdate(body, 'middleName'),
      lastName:            typeof body.lastName  === 'string' ? body.lastName.trim()  : undefined,
      suffix:              optionalStringUpdate(body, 'suffix'),
      religiousOrderId:    'religiousOrderId' in body ? (body.religiousOrderId || null) : undefined,
      styleOfAddress:      optionalStringUpdate(body, 'styleOfAddress'),
      portraitUrl:         optionalStringUpdate(body, 'portraitUrl'),
      photoCredit:         optionalStringUpdate(body, 'photoCredit'),
      dateOfBirth:         optionalDateUpdate(body, 'dateOfBirth'),
      dateOfDeath:         optionalDateUpdate(body, 'dateOfDeath'),
      laicizedDate:        optionalDateUpdate(body, 'laicizedDate'),
      laicizationReason:   optionalStringUpdate(body, 'laicizationReason'),
      placeOfBirth:        optionalStringUpdate(body, 'placeOfBirth'),
      catholicHierarchyId: optionalStringUpdate(body, 'catholicHierarchyId'),
      gcatholicId:         optionalStringUpdate(body, 'gcatholicId'),
      wikidataId:          optionalStringUpdate(body, 'wikidataId'),
      wikipediaUrl:        optionalStringUpdate(body, 'wikipediaUrl'),
      motto:               optionalStringUpdate(body, 'motto'),
      diocesanBioUrl:      optionalStringUpdate(body, 'diocesanBioUrl'),
      verificationStatus:  'verificationStatus' in body ? body.verificationStatus : undefined,
      scope:               'scope' in body ? body.scope : undefined,
    },
  })

  return NextResponse.json({ ok: true, id: person.id })
}
