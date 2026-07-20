import type { SeeTypeLike } from './formatSeeName'

export const SEE_TYPE_OPTIONS: { value: SeeTypeLike; label: string }[] = [
  { value: 'DIOCESE', label: 'Diocese' },
  { value: 'ARCHDIOCESE', label: 'Archdiocese' },
  { value: 'EPARCHY', label: 'Eparchy' },
  { value: 'ARCHEPARCHY', label: 'Archeparchy' },
  { value: 'APOSTOLIC_EXARCHATE', label: 'Apostolic Exarchate' },
  { value: 'MILITARY_ORDINARIATE', label: 'Military Ordinariate' },
  { value: 'PERSONAL_ORDINARIATE', label: 'Personal Ordinariate' },
  { value: 'TERRITORIAL_PRELATURE', label: 'Territorial Prelature' },
  { value: 'APOSTOLIC_VICARIATE', label: 'Apostolic Vicariate' },
  { value: 'NUNCIATURE', label: 'Nunciature' },
  { value: 'VATICAN_ENTITY', label: 'Vatican Entity' },
  { value: 'TITULAR_SEE', label: 'Titular See' },
  { value: 'HOLY_SEE', label: 'Holy See' },
]

export const SEE_TYPE_VALUES: SeeTypeLike[] = SEE_TYPE_OPTIONS.map((o) => o.value)

export function isSeeTypeLike(value: string): value is SeeTypeLike {
  return (SEE_TYPE_VALUES as string[]).includes(value)
}
