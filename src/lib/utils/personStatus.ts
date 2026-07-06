export interface LaicizationFields {
  laicizedDate?: Date | string | null
  laicizationReason?: string | null
}

export interface CardinalateStatusFields {
  cardinalate?: {
    dateCreated?: Date | string | null
    dateEnded?: Date | string | null
  } | null
}

export function isLaicized(person: LaicizationFields): boolean {
  return !!person.laicizedDate
}

export function isCurrentCardinal(person: CardinalateStatusFields): boolean {
  if (!person.cardinalate || person.cardinalate.dateEnded) return false
  if (person.cardinalate.dateCreated) {
    const d = person.cardinalate.dateCreated instanceof Date
      ? person.cardinalate.dateCreated
      : new Date(String(person.cardinalate.dateCreated))
    if (d > new Date()) return false
  }
  return true
}

export function getRankColor({
  isLaicized: laicized,
  isCardinal,
  isPriestElect,
}: {
  isLaicized: boolean
  isCardinal: boolean
  isPriestElect: boolean
}): string {
  if (laicized || isPriestElect) return '#1A1714'
  if (isCardinal) return '#C41E3A'
  return '#007A00'
}

export function formatLaicizationReason(reason: string | null | undefined): string {
  switch (reason) {
    case 'dismissed_from_clerical_state':
      return 'Dismissed from the clerical state'
    case 'dispensed_from_clerical_state':
      return 'Dispensed from the clerical state'
    case 'laicized':
    default:
      return 'Laicized'
  }
}

export function formatCardinalateEndReason(reason: string | null | undefined): string {
  switch (reason) {
    case 'resigned_from_cardinalate':
      return 'Resigned from the College of Cardinals'
    case 'removed_from_cardinalate':
      return 'Removed from the College of Cardinals'
    case 'renounced_cardinalate':
      return 'Renounced the cardinalate'
    default:
      return 'Left the College of Cardinals'
  }
}
