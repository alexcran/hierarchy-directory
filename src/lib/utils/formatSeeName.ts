/**
 * The full set of SeeType enum values (kept as a local string-literal union,
 * rather than importing the Prisma-generated enum, so this module stays safe
 * to import from client components).
 */
export type SeeTypeLike =
  | 'DIOCESE'
  | 'ARCHDIOCESE'
  | 'EPARCHY'
  | 'ARCHEPARCHY'
  | 'APOSTOLIC_EXARCHATE'
  | 'MILITARY_ORDINARIATE'
  | 'PERSONAL_ORDINARIATE'
  | 'TERRITORIAL_PRELATURE'
  | 'APOSTOLIC_VICARIATE'
  | 'NUNCIATURE'
  | 'VATICAN_ENTITY'
  | 'TITULAR_SEE'
  | 'HOLY_SEE'

/** SeeTypes whose ordinary is addressed as "Archbishop" rather than "Bishop." */
export const ARCHBISHOP_TIER_SEE_TYPES: ReadonlySet<SeeTypeLike> = new Set<SeeTypeLike>(['ARCHDIOCESE', 'ARCHEPARCHY'])

const OF_PLACE_LABELS: Partial<Record<SeeTypeLike, string>> = {
  DIOCESE: 'Diocese',
  ARCHDIOCESE: 'Archdiocese',
  EPARCHY: 'Eparchy',
  ARCHEPARCHY: 'Archeparchy',
  APOSTOLIC_EXARCHATE: 'Apostolic Exarchate',
  TERRITORIAL_PRELATURE: 'Prelature',
  APOSTOLIC_VICARIATE: 'Apostolic Vicariate',
}

/**
 * Returns the full display name for a See, e.g.:
 *
 *   ("Yakima", "DIOCESE")                              -> "Diocese of Yakima"
 *   ("Baltimore", "ARCHDIOCESE")                        -> "Archdiocese of Baltimore"
 *   ("Nova Germania", "TITULAR_SEE")                    -> "Titular See of Nova Germania"
 *   ("Archdiocese for the Military Services, USA", "MILITARY_ORDINARIATE") -> unchanged (stored verbatim)
 *   ("United States", "NUNCIATURE")                     -> "Apostolic Nunciature to United States"
 *   (_, "HOLY_SEE")                                     -> "Holy See"
 *
 * MILITARY_ORDINARIATE, PERSONAL_ORDINARIATE, and VATICAN_ENTITY sees store
 * their full institutional name directly (they don't follow the
 * "[type] of [place]" pattern), so `name` is returned verbatim for those.
 */
export function formatSeeName(
  name: string,
  seeType: SeeTypeLike,
  namePrefixOverride?: string | null,
): string {
  switch (seeType) {
    case 'MILITARY_ORDINARIATE':
    case 'PERSONAL_ORDINARIATE':
    case 'VATICAN_ENTITY':
      return name
    case 'NUNCIATURE':
      return `Apostolic Nunciature to ${name}`
    case 'HOLY_SEE':
      return 'Holy See'
    case 'TITULAR_SEE':
      return `Titular See of ${name}`
    default: {
      const label = OF_PLACE_LABELS[seeType] ?? 'Diocese'
      const prefix = namePrefixOverride ?? 'of'
      return `${label} ${prefix} ${name}`
    }
  }
}
