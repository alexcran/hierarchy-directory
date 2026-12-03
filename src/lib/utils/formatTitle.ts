import { ARCHBISHOP_TIER_SEE_TYPES, formatSeeName, type SeeTypeLike } from './formatSeeName'

// Roles whose formatRoleTitle already names the see ("President of X").
const ROLES_WITH_SEE_IN_TITLE = new Set([
  'curial_president', 'curial_member', 'papal_legate', 'vicar_general', 'archpriest',
])

/**
 * Full title for an assignment, e.g. "Auxiliary Bishop of Washington",
 * "Prefect of the Dicastery for Bishops", "Apostolic Nuncio to Brazil".
 * titleOverride always wins.
 */
export function formatAssignmentTitle(a: {
  role: string
  titleOverride?: string | null
  see: { name: string; seeType: SeeTypeLike; namePrefixOverride?: string | null }
}): string {
  if (a.titleOverride) return a.titleOverride
  const seeName = formatSeeName(a.see.name, a.see.seeType, a.see.namePrefixOverride)
  const role = formatRoleTitle(a.role.replace(/_emeritus$/, ''), seeName, a.see.seeType)
  const emeritus = a.role.endsWith('_emeritus') ? ' Emeritus' : ''
  if (ROLES_WITH_SEE_IN_TITLE.has(a.role)) {
    // Vatican bodies read with "the": "President of the Pontifical Ecclesiastical Academy"
    return a.see.seeType === 'VATICAN_ENTITY'
      ? role.replace(` of ${seeName}`, ` of the ${a.see.name.replace(/^the /i, '')}`)
      : role
  }
  switch (a.see.seeType) {
    case 'NUNCIATURE':
      return `${role}${emeritus} to ${a.see.name}`
    case 'VATICAN_ENTITY':
    case 'MILITARY_ORDINARIATE':
    case 'PERSONAL_ORDINARIATE':
      return `${role}${emeritus} of the ${a.see.name.replace(/^the /i, '')}`
    case 'HOLY_SEE':
      return `${role}${emeritus} of the Holy See`
    default:
      // namePrefixOverride replaces the "of" in "Diocese of X" (formatSeeName), so it does here too
      return `${role}${emeritus} ${a.see.namePrefixOverride ?? 'of'} ${a.see.name}`
  }
}

/** "Titular Bishop of Ucres" / "Titular Archbishop of Vosinium", or null. */
export function formatTitularTitle(a: { titularSee?: string | null; titularArchbishop?: boolean }): string | null {
  if (!a.titularSee) return null
  return `Titular ${a.titularArchbishop ? 'Archbishop' : 'Bishop'} of ${a.titularSee}`
}

export function formatRoleTitle(role: string, seeName: string, seeType?: SeeTypeLike | null): string {
  switch (role) {
    case 'ordinary':
    case 'diocesan_bishop':
      return seeType && ARCHBISHOP_TIER_SEE_TYPES.has(seeType) ? 'Archbishop' : 'Bishop'
    case 'auxiliary':
      return 'Auxiliary Bishop'
    case 'bishop_elect':
      return 'Bishop-elect'
    case 'archbishop_elect':
      return 'Archbishop-elect'
    case 'auxiliary_bishop_elect':
      return 'Auxiliary Bishop-elect'
    case 'coadjutor':
      return seeType && ARCHBISHOP_TIER_SEE_TYPES.has(seeType) ? 'Coadjutor Archbishop' : 'Coadjutor Bishop'
    case 'apostolic_administrator':
      return 'Apostolic Administrator'
    case 'apostolic_nuncio':
      return 'Apostolic Nuncio'
    case 'curial_prefect':
      return 'Prefect'
    case 'curial_secretary':
      return 'Secretary'
    case 'curial_president':
      return `President of ${seeName}`
    case 'curial_member':
      return `Member of ${seeName}`
    case 'papal_legate':
      return `Papal Legate to ${seeName}`
    case 'vicar_general':
      return `Vicar General of ${seeName}`
    case 'archpriest':
      return `Archpriest of ${seeName}`
    case 'archbishop_emeritus': {
      const loc = seeName.replace(/^.+? of /, '')
      return loc && loc !== seeName ? `Archbishop Emeritus of ${loc}` : 'Archbishop Emeritus'
    }
    case 'bishop_emeritus': {
      const loc = seeName.replace(/^.+? of /, '')
      return loc && loc !== seeName ? `Bishop Emeritus of ${loc}` : 'Bishop Emeritus'
    }
    case 'auxiliary_emeritus': {
      const loc = seeName.replace(/^.+? of /, '')
      return loc && loc !== seeName ? `Auxiliary Bishop Emeritus of ${loc}` : 'Auxiliary Bishop Emeritus'
    }
    case 'coadjutor_emeritus': {
      const loc = seeName.replace(/^.+? of /, '')
      return loc && loc !== seeName ? `Coadjutor Bishop Emeritus of ${loc}` : 'Coadjutor Bishop Emeritus'
    }
    default:
      return role.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
  }
}
