import type { ReviewEntityType } from '@prisma/client'
import { isSeeTypeLike } from '@/lib/utils/seeTypes'

export type FieldKind =
  | 'string'
  | 'nullableString'
  | 'date'
  | 'nullableDate'
  | 'int'
  | 'nullableInt'
  | 'float'
  | 'nullableFloat'
  | 'boolean'
  | 'seeType'

// Allowlists of scalar fields eligible for auto-apply. Deliberately excludes
// id/slug, foreign keys (religiousOrderId, riteId, countryId, metropolitanSeeId,
// personId, seeId), verificationStatus/scope (meta fields, not a review target),
// and timestamps — those always require manual handling.

export const PERSON_FIELDS: Record<string, FieldKind> = {
  firstName: 'string',
  middleName: 'nullableString',
  lastName: 'string',
  suffix: 'nullableString',
  dateOfBirth: 'nullableDate',
  placeOfBirth: 'nullableString',
  dateOfDeath: 'nullableDate',
  laicizedDate: 'nullableDate',
  laicizationReason: 'nullableString',
  styleOfAddress: 'nullableString',
  portraitUrl: 'nullableString',
  photoCredit: 'nullableString',
  photoLicense: 'nullableString',
  motto: 'nullableString',
  catholicHierarchyId: 'nullableString',
  gcatholicId: 'nullableString',
  wikidataId: 'nullableString',
  viafId: 'nullableString',
  wikipediaUrl: 'nullableString',
  diocesanBioUrl: 'nullableString',
  nationality: 'nullableString',
  bioSummary: 'nullableString',
}

// cathedralLatitude/cathedralLongitude are Decimal — excluded from auto-apply,
// edit those manually.
export const SEE_FIELDS: Record<string, FieldKind> = {
  name: 'string',
  namePrefixOverride: 'nullableString',
  stateRegion: 'nullableString',
  seeCity: 'nullableString',
  latinName: 'nullableString',
  isMetropolitan: 'boolean',
  dateErected: 'nullableDate',
  dateSuppressed: 'nullableDate',
  cathedralName: 'nullableString',
  coCathedralName: 'nullableString',
  cathedralAddress: 'nullableString',
  coatOfArmsUrl: 'nullableString',
  wikidataId: 'nullableString',
  patronSaint: 'nullableString',
  cathedralDedication: 'nullableString',
  catholicPopulation: 'nullableInt',
  totalPopulation: 'nullableInt',
  numParishes: 'nullableInt',
  squareMiles: 'nullableInt',
  isUsccbTerritory: 'boolean',
  area: 'nullableFloat',
  seeType: 'seeType',
}

export const ASSIGNMENT_FIELDS: Record<string, FieldKind> = {
  role: 'string',
  titleOverride: 'nullableString',
  startDate: 'date',
  installedDate: 'nullableDate',
  endDate: 'nullableDate',
  startReason: 'string',
  endReason: 'nullableString',
  appointingPope: 'nullableString',
  titularSee: 'nullableString',
  titularArchbishop: 'boolean',
  isCurrent: 'boolean',
}

const FIELDS_BY_ENTITY_TYPE: Record<ReviewEntityType, Record<string, FieldKind>> = {
  PERSON: PERSON_FIELDS,
  SEE: SEE_FIELDS,
  ASSIGNMENT: ASSIGNMENT_FIELDS,
}

export function getFieldKind(entityType: ReviewEntityType, field: string): FieldKind | null {
  return FIELDS_BY_ENTITY_TYPE[entityType][field] ?? null
}

function toNullable(raw: string | null): string | null {
  return raw !== null && raw.trim() ? raw.trim() : null
}

/** Coerces a raw string (as stored on DataReview.suggestedValue) into the value Prisma expects. Throws on invalid input. */
export function coerceFieldValue(kind: FieldKind, raw: string | null): unknown {
  switch (kind) {
    case 'string': {
      const value = toNullable(raw)
      if (value === null) throw new Error('Value is required')
      return value
    }
    case 'nullableString':
      return toNullable(raw)
    case 'date':
    case 'nullableDate': {
      const value = toNullable(raw)
      if (value === null) {
        if (kind === 'date') throw new Error('Date is required')
        return null
      }
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) throw new Error(`Invalid date: ${value}`)
      return date
    }
    case 'int':
    case 'nullableInt': {
      const value = toNullable(raw)
      if (value === null) {
        if (kind === 'int') throw new Error('Value is required')
        return null
      }
      const n = Number.parseInt(value, 10)
      if (Number.isNaN(n)) throw new Error(`Invalid integer: ${value}`)
      return n
    }
    case 'float':
    case 'nullableFloat': {
      const value = toNullable(raw)
      if (value === null) {
        if (kind === 'float') throw new Error('Value is required')
        return null
      }
      const n = Number.parseFloat(value)
      if (Number.isNaN(n)) throw new Error(`Invalid number: ${value}`)
      return n
    }
    case 'boolean': {
      const value = toNullable(raw)?.toLowerCase()
      if (value === 'true') return true
      if (value === 'false') return false
      throw new Error(`Invalid boolean: ${raw}`)
    }
    case 'seeType': {
      const value = toNullable(raw)
      if (value === null) throw new Error('See type is required')
      if (!isSeeTypeLike(value)) throw new Error(`Invalid see type: ${value}`)
      return value
    }
  }
}
