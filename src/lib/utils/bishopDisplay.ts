import { formatName } from './formatName'
import { formatRoleTitle } from './formatTitle'
import { formatSeeName, type SeeTypeLike } from './formatSeeName'

// ─── Input type ───────────────────────────────────────────────────────────────

export interface PersonDisplayInput {
  firstName: string
  middleName?: string | null
  lastName: string
  suffix?: string | null
  religiousOrder?: { abbreviation: string } | string | null
  laicizedDate?: Date | string | null
  styleOfAddress?: string | null
  cardinalate?: {
    dateCreated?: Date | string | null
    dateEnded?: Date | string | null
  } | null
  currentRole?: string | null
  // Date of the earliest episcopal consecration record (past or future)
  firstConsecrationDate?: Date | string | null
  riteType?: string | null
  currentSee?: {
    name: string
    seeType: SeeTypeLike
    namePrefixOverride?: string | null
  } | null
}

// ─── Display status ───────────────────────────────────────────────────────────

export type BishopDisplayStatus =
  | 'laicized'
  | 'priest_elect'   // elect role + no past episcopal consecration
  | 'bishop'         // all other serving bishops/archbishops/emeriti
  | 'cardinal_elect' // cardinalate.dateCreated is in the future
  | 'cardinal'       // active cardinal (dateCreated past, no dateEnded)

function toDate(d: Date | string | null | undefined): Date | null {
  if (!d) return null
  return d instanceof Date ? d : new Date(String(d))
}

export function getDisplayStatus(p: PersonDisplayInput): BishopDisplayStatus {
  if (p.laicizedDate) return 'laicized'

  const now = new Date()

  if (p.cardinalate && !p.cardinalate.dateEnded) {
    if (p.cardinalate.dateCreated) {
      const created = toDate(p.cardinalate.dateCreated)
      if (created && created > now) return 'cardinal_elect'
    }
    return 'cardinal'
  }

  const role = p.currentRole ?? ''
  if (role.endsWith('_elect')) {
    const consDate = toDate(p.firstConsecrationDate)
    if (!consDate || consDate > now) return 'priest_elect'
  }

  return 'bishop'
}

// ─── Name prefix ──────────────────────────────────────────────────────────────

export function getNamePrefix(p: PersonDisplayInput): string | null {
  const status = getDisplayStatus(p)
  // Cardinals use "First Cardinal Last" format — no prefix
  // Priest-elects: bare name, no prefix
  // Laicized: no prefix
  if (status === 'laicized' || status === 'cardinal' || status === 'priest_elect') return null
  return 'Most Rev.'
}

// ─── Display name ─────────────────────────────────────────────────────────────

export function getDisplayName(p: PersonDisplayInput): string {
  const status = getDisplayStatus(p)
  return formatName(p, {
    isCardinal: status === 'cardinal',
    honorificLabel: getNamePrefix(p),
  })
}

// ─── Style of address ─────────────────────────────────────────────────────────

export function getStyleOfAddress(p: PersonDisplayInput): string {
  const status = getDisplayStatus(p)
  if (status === 'laicized') return ''
  if (p.styleOfAddress) return p.styleOfAddress
  if (status === 'cardinal') return 'His Eminence'
  if (status === 'priest_elect') return 'The Reverend'
  const role = p.currentRole ?? ''
  if (role === 'patriarch' || role === 'major_archbishop') return 'His Beatitude'
  if (role === 'metropolitan' && p.riteType === 'eastern') return 'His Grace'
  return 'His Excellency'
}

// ─── Rank color ───────────────────────────────────────────────────────────────

export function getRankColor(p: PersonDisplayInput): string {
  const status = getDisplayStatus(p)
  if (status === 'laicized' || status === 'priest_elect') return '#1A1714'
  if (status === 'cardinal') return '#C41E3A'
  return '#007A00'
}

export function getSoaColor(soa: string): string {
  if (!soa || soa === 'Reverend' || soa === 'The Reverend') return '#1A1714'
  return soa === 'His Eminence' ? '#C41E3A' : '#007A00'
}

// ─── Title and see display ────────────────────────────────────────────────────

export function getCurrentTitle(p: PersonDisplayInput): string | null {
  if (!p.currentRole || !p.currentSee) return null
  const seeName = formatSeeName(p.currentSee.name, p.currentSee.seeType, p.currentSee.namePrefixOverride ?? null)
  return formatRoleTitle(p.currentRole, p.currentRole.endsWith('_emeritus') ? '' : seeName, p.currentSee.seeType)
}

export function getCurrentSeeDisplay(p: PersonDisplayInput): string | null {
  if (!p.currentSee) return null
  return formatSeeName(p.currentSee.name, p.currentSee.seeType, p.currentSee.namePrefixOverride ?? null)
}
