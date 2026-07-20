import prisma from '@/lib/prisma'
import { formatSeeName } from '@/lib/utils/formatSeeName'

type EntityKind = 'bishop' | 'diocese'

type WikidataClaim = {
  mainsnak?: {
    datavalue?: {
      value?: unknown
    }
  }
  qualifiers?: Record<string, Array<{ datavalue?: { value?: unknown } }>>
}

type WikidataEntity = {
  id: string
  labels?: Record<string, { value: string }>
  claims?: Record<string, WikidataClaim[]>
  sitelinks?: Record<string, { url?: string; title?: string }>
}

type EntityResponse = {
  entities?: Record<string, WikidataEntity>
}

export type ImportAssignment = {
  role: string
  positionLabel: string
  seeQid: string | null
  seeLabel: string | null
  matchedSeeId: string | null
  matchedSeeName: string | null
  startDate: string
  endDate: string
}

export type BishopImportPreview = {
  kind: 'bishop'
  qid: string
  wikipediaUrl: string
  fields: {
    firstName: string
    middleName: string
    lastName: string
    suffix: string
    dateOfBirth: string
    placeOfBirth: string
    dateOfDeath: string
    nationality: string
    religiousOrderId: string
    religiousOrderLabel: string
    education: string
    priestOrdDate: string
    episcopalConsDate: string
    catholicHierarchyId: string
    wikidataId: string
    wikipediaUrl: string
  }
  portraitUrl: string
  assignments: ImportAssignment[]
}

export type DioceseImportPreview = {
  kind: 'diocese'
  qid: string
  wikipediaUrl: string
  fields: {
    name: string
    seeType: string
    countryId: string
    countryLabel: string
    stateRegion: string
    dateErected: string
    riteId: string
    riteLabel: string
    metropolitanSeeId: string
    metropolitanSeeName: string
    website: string
    wikidataId: string
  }
  coatOfArmsUrl: string
}

export type ImportPreview = BishopImportPreview | DioceseImportPreview

const WIKIDATA_ENTITY_PROPS = [
  'claims',
  'labels',
  'sitelinks',
].join('|')

const QID_RE = /^Q\d+$/i

export function parseWikidataInput(input: string): { qid?: string; wikipediaTitle?: string } {
  const trimmed = input.trim()
  if (QID_RE.test(trimmed)) return { qid: trimmed.toUpperCase() }

  try {
    const url = new URL(trimmed)
    if (url.hostname === 'www.wikidata.org' && url.pathname.startsWith('/wiki/')) {
      const qid = decodeURIComponent(url.pathname.split('/').pop() ?? '')
      if (QID_RE.test(qid)) return { qid: qid.toUpperCase() }
    }
    if (url.hostname === 'en.wikipedia.org' && url.pathname.startsWith('/wiki/')) {
      return { wikipediaTitle: decodeURIComponent(url.pathname.replace(/^\/wiki\//, '')).replace(/_/g, ' ') }
    }
  } catch {
    return {}
  }

  return {}
}

export async function resolveQid(input: string): Promise<{ qid: string; wikipediaUrl: string }> {
  const parsed = parseWikidataInput(input)
  if (parsed.qid) {
    return { qid: parsed.qid, wikipediaUrl: '' }
  }

  if (!parsed.wikipediaTitle) throw new Error('Enter an English Wikipedia URL, Wikidata URL, or QID.')

  const url = new URL('https://en.wikipedia.org/w/api.php')
  url.searchParams.set('action', 'query')
  url.searchParams.set('format', 'json')
  url.searchParams.set('prop', 'pageprops')
  url.searchParams.set('redirects', '1')
  url.searchParams.set('titles', parsed.wikipediaTitle)

  const data = await fetchJson<{ query?: { pages?: Record<string, { pageprops?: { wikibase_item?: string }; title?: string }> } }>(url)
  const page = Object.values(data.query?.pages ?? {})[0]
  const qid = page?.pageprops?.wikibase_item
  if (!qid) throw new Error('No Wikidata item is linked from that Wikipedia page.')

  return {
    qid,
    wikipediaUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title ?? parsed.wikipediaTitle).replace(/%20/g, '_')}`,
  }
}

export async function findDuplicate(kind: EntityKind, qid: string) {
  if (kind === 'bishop') {
    const person = await prisma.person.findUnique({
      where: { wikidataId: qid },
      select: { id: true, firstName: true, middleName: true, lastName: true, suffix: true },
    })
    if (!person) return null
    return {
      id: person.id,
      label: [person.firstName, person.middleName, person.lastName, person.suffix].filter(Boolean).join(' '),
      adminUrl: `/admin/bishops/${person.id}`,
    }
  }

  const see = await prisma.see.findUnique({
    where: { wikidataId: qid },
    select: { id: true, name: true, seeType: true },
  })
  if (!see) return null
  return {
    id: see.id,
    label: formatSeeName(see.name, see.seeType, null),
    adminUrl: `/admin/dioceses/${see.id}`,
  }
}

export async function buildPreview(kind: EntityKind, qid: string, wikipediaUrl: string): Promise<ImportPreview> {
  const entity = await getEntity(qid)
  const label = englishLabel(entity)
  if (!label) throw new Error("This doesn't appear to be a Catholic bishop/diocese on Wikidata. Check the link and try again.")
  if (kind === 'bishop' && !hasInstance(entity, 'Q5')) {
    throw new Error("This doesn't appear to be a Catholic bishop/diocese on Wikidata. Check the link and try again.")
  }
  if (kind === 'diocese' && !isLikelyDiocese(entity, label)) {
    throw new Error("This doesn't appear to be a Catholic bishop/diocese on Wikidata. Check the link and try again.")
  }

  const enwikiUrl = wikipediaUrl || entity.sitelinks?.enwiki?.url || ''
  if (kind === 'bishop') return buildBishopPreview(entity, qid, enwikiUrl)
  return buildDiocesePreview(entity, qid, enwikiUrl)
}

async function buildBishopPreview(entity: WikidataEntity, qid: string, wikipediaUrl: string): Promise<BishopImportPreview> {
  const label = englishLabel(entity)
  const name = splitPersonName(label)
  const placeOfBirthQid = entityId(claimValue(entity, 'P19'))
  const nationalityQids = claimValues(entity, 'P27').map(entityId).filter(isString)
  const orderQid = entityId(claimValue(entity, 'P611'))
  const educationQids = claimValues(entity, 'P69').map(entityId).filter(isString)
  const image = stringClaim(entity, 'P18')

  const labels = await getLabels([
    placeOfBirthQid,
    ...nationalityQids,
    orderQid,
    ...educationQids,
    ...assignmentQids(entity),
  ].filter(isString))

  const orderLabel = orderQid ? labels[orderQid] ?? '' : ''
  const religiousOrder = orderLabel ? await matchReligiousOrder(orderLabel) : null

  return {
    kind: 'bishop',
    qid,
    wikipediaUrl,
    fields: {
      firstName: name.firstName,
      middleName: name.middleName,
      lastName: name.lastName,
      suffix: name.suffix,
      dateOfBirth: dateClaim(entity, 'P569'),
      placeOfBirth: placeOfBirthQid ? labels[placeOfBirthQid] ?? '' : '',
      dateOfDeath: dateClaim(entity, 'P570'),
      nationality: nationalityQids.map(id => labels[id]).filter(Boolean).join(', '),
      religiousOrderId: religiousOrder?.id ?? '',
      religiousOrderLabel: orderLabel,
      education: educationQids.map(id => labels[id]).filter(Boolean).join(', '),
      priestOrdDate: dateClaim(entity, 'P2789'),
      episcopalConsDate: dateClaim(entity, 'P1598') || dateClaim(entity, 'P571'),
      catholicHierarchyId: '',
      wikidataId: qid,
      wikipediaUrl,
    },
    portraitUrl: image ? commonsFileUrl(image) : '',
    assignments: await buildAssignments(entity, labels),
  }
}

async function buildDiocesePreview(entity: WikidataEntity, qid: string, wikipediaUrl: string): Promise<DioceseImportPreview> {
  const label = englishLabel(entity)
  const countryQid = entityId(claimValue(entity, 'P17'))
  const stateQid = entityId(claimValue(entity, 'P131'))
  const riteQid = entityId(claimValue(entity, 'P3075')) ?? entityId(claimValue(entity, 'P140'))
  const provinceQid = entityId(claimValue(entity, 'P361'))
  const coat = stringClaim(entity, 'P94')
  const instanceQids = claimValues(entity, 'P31').map(entityId).filter(isString)
  const labels = await getLabels([countryQid, stateQid, riteQid, provinceQid].filter(isString))
  const country = countryQid ? await matchCountry(labels[countryQid] ?? '') : null
  const rite = riteQid ? await matchRite(labels[riteQid] ?? '') : await matchRite('Latin')
  const metro = provinceQid ? await matchSee(provinceQid, labels[provinceQid] ?? '') : null

  return {
    kind: 'diocese',
    qid,
    wikipediaUrl,
    fields: {
      name: stripDiocesePrefix(label),
      seeType: inferSeeType(instanceQids, label),
      countryId: country?.id ?? '',
      countryLabel: countryQid ? labels[countryQid] ?? '' : '',
      stateRegion: stateQid ? labels[stateQid] ?? '' : '',
      dateErected: dateClaim(entity, 'P571'),
      riteId: rite?.id ?? '',
      riteLabel: riteQid ? labels[riteQid] ?? '' : rite?.name ?? '',
      metropolitanSeeId: metro?.id ?? '',
      metropolitanSeeName: metro?.name ?? '',
      website: stringClaim(entity, 'P856'),
      wikidataId: qid,
    },
    coatOfArmsUrl: coat ? commonsFileUrl(coat) : '',
  }
}

async function buildAssignments(entity: WikidataEntity, labels: Record<string, string>): Promise<ImportAssignment[]> {
  const claims = entity.claims?.P39 ?? []
  const rows = await Promise.all(claims.map(async claim => {
    const positionQid = entityId(claim.mainsnak?.datavalue?.value)
    const seeQid = firstEntityQualifier(claim, ['P642', 'P708', 'P1001'])
    const seeLabel = seeQid ? labels[seeQid] ?? '' : ''
    const matched = seeQid || seeLabel ? await matchSee(seeQid, seeLabel) : null
    const positionLabel = positionQid ? labels[positionQid] ?? '' : ''

    return {
      role: guessRole(positionLabel),
      positionLabel,
      seeQid: seeQid ?? null,
      seeLabel: seeLabel || null,
      matchedSeeId: matched?.id ?? null,
      matchedSeeName: matched?.name ?? null,
      startDate: qualifierDate(claim, 'P580'),
      endDate: qualifierDate(claim, 'P582'),
    }
  }))

  return rows.filter(row => row.positionLabel || row.seeLabel || row.startDate)
}

async function getEntity(qid: string): Promise<WikidataEntity> {
  const url = new URL('https://www.wikidata.org/w/api.php')
  url.searchParams.set('action', 'wbgetentities')
  url.searchParams.set('format', 'json')
  url.searchParams.set('ids', qid)
  url.searchParams.set('props', WIKIDATA_ENTITY_PROPS)
  url.searchParams.set('languages', 'en')
  url.searchParams.set('sitefilter', 'enwiki')
  const data = await fetchJson<EntityResponse>(url)
  const entity = data.entities?.[qid]
  if (!entity || 'missing' in entity) throw new Error("This doesn't appear to be a Catholic bishop/diocese on Wikidata. Check the link and try again.")
  return entity
}

async function getLabels(qids: string[]): Promise<Record<string, string>> {
  const unique = Array.from(new Set(qids)).filter(Boolean)
  const labels: Record<string, string> = {}
  for (let i = 0; i < unique.length; i += 50) {
    const url = new URL('https://www.wikidata.org/w/api.php')
    url.searchParams.set('action', 'wbgetentities')
    url.searchParams.set('format', 'json')
    url.searchParams.set('ids', unique.slice(i, i + 50).join('|'))
    url.searchParams.set('props', 'labels')
    url.searchParams.set('languages', 'en')
    const data = await fetchJson<EntityResponse>(url)
    for (const [id, entity] of Object.entries(data.entities ?? {})) {
      labels[id] = englishLabel(entity)
    }
  }
  return labels
}

async function fetchJson<T>(url: URL): Promise<T> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'hierarchy-directory-admin-import/1.0 (admin import tool)' },
    next: { revalidate: 0 },
  })
  if (!res.ok) throw new Error('Wikidata API is unreachable. Try again in a moment.')
  return res.json() as Promise<T>
}

function englishLabel(entity: WikidataEntity): string {
  return entity.labels?.en?.value ?? ''
}

function claimValue(entity: WikidataEntity, property: string): unknown {
  return entity.claims?.[property]?.[0]?.mainsnak?.datavalue?.value
}

function claimValues(entity: WikidataEntity, property: string): unknown[] {
  return (entity.claims?.[property] ?? []).map(claim => claim.mainsnak?.datavalue?.value).filter(Boolean)
}

function entityId(value: unknown): string | null {
  if (value && typeof value === 'object' && 'id' in value && typeof value.id === 'string') return value.id
  return null
}

function stringClaim(entity: WikidataEntity, property: string): string {
  const value = claimValue(entity, property)
  return typeof value === 'string' ? value : ''
}

function dateClaim(entity: WikidataEntity, property: string): string {
  return parseWikidataDate(claimValue(entity, property))
}

function qualifierDate(claim: WikidataClaim, property: string): string {
  return parseWikidataDate(claim.qualifiers?.[property]?.[0]?.datavalue?.value)
}

function parseWikidataDate(value: unknown): string {
  if (!value || typeof value !== 'object' || !('time' in value) || typeof value.time !== 'string') return ''
  const match = value.time.match(/[+-](\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : ''
}

function firstEntityQualifier(claim: WikidataClaim, properties: string[]): string | null {
  for (const property of properties) {
    const qid = entityId(claim.qualifiers?.[property]?.[0]?.datavalue?.value)
    if (qid) return qid
  }
  return null
}

function assignmentQids(entity: WikidataEntity): string[] {
  return (entity.claims?.P39 ?? []).flatMap(claim => [
    entityId(claim.mainsnak?.datavalue?.value),
    firstEntityQualifier(claim, ['P642', 'P708', 'P1001']),
  ]).filter(isString)
}

function isString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function commonsFileUrl(fileName: string): string {
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName).replace(/%20/g, '_')}`
}

function splitPersonName(label: string) {
  const suffixes = new Set(['Jr.', 'Sr.', 'II', 'III', 'IV', 'V'])
  const orderStart = label.search(/\b(O\.|S\.|C\.|M\.|F\.|Cap\.|OP|SJ)\b/)
  const withoutPostnominals = orderStart > 0 ? label.slice(0, orderStart).trim().replace(/,$/, '') : label
  const parts = withoutPostnominals.split(/\s+/).filter(Boolean)
  let suffix = ''
  if (parts.length > 2 && suffixes.has(parts[parts.length - 1])) suffix = parts.pop() ?? ''
  return {
    firstName: parts[0] ?? '',
    middleName: parts.length > 2 ? parts.slice(1, -1).join(' ') : '',
    lastName: parts.length > 1 ? parts[parts.length - 1] : '',
    suffix,
  }
}

function guessRole(label: string): string {
  const lower = label.toLowerCase()
  if (lower.includes('archbishop')) return 'archbishop'
  if (lower.includes('auxiliary')) return 'auxiliary_bishop'
  if (lower.includes('coadjutor')) return 'coadjutor_bishop'
  if (lower.includes('administrator')) return 'administrator'
  if (lower.includes('bishop')) return 'bishop'
  return lower.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 50) || 'bishop'
}

function stripDiocesePrefix(label: string): string {
  return label
    .replace(/^(Roman Catholic )?(Metropolitan )?(Archdiocese|Diocese|Eparchy|Archeparchy|Apostolic Exarchate|Personal Ordinariate) of /i, '')
    .trim()
}

function inferSeeType(instanceQids: string[], label: string): string {
  if (instanceQids.includes('Q3146899') || /archdiocese/i.test(label)) return 'ARCHDIOCESE'
  if (/archeparchy/i.test(label)) return 'ARCHEPARCHY'
  if (/eparchy/i.test(label)) return 'EPARCHY'
  if (/ordinariate/i.test(label)) return 'PERSONAL_ORDINARIATE'
  if (/exarchate/i.test(label)) return 'APOSTOLIC_EXARCHATE'
  return 'DIOCESE'
}

function hasInstance(entity: WikidataEntity, qid: string): boolean {
  return claimValues(entity, 'P31').map(entityId).includes(qid)
}

function isLikelyDiocese(entity: WikidataEntity, label: string): boolean {
  const knownTypes = new Set(['Q3146', 'Q3146899'])
  const instanceQids = claimValues(entity, 'P31').map(entityId).filter(isString)
  return instanceQids.some(qid => knownTypes.has(qid)) || /(arch)?diocese|eparchy|archeparchy|ordinariate|exarchate/i.test(label)
}

async function matchReligiousOrder(label: string) {
  const normalized = normalize(label)
  const orders = await prisma.religiousOrder.findMany({ select: { id: true, fullName: true, commonName: true, abbreviation: true } })
  return orders.find(order =>
    [order.fullName, order.commonName, order.abbreviation].filter(Boolean).some(value => {
      const candidate = normalize(value ?? '')
      return candidate === normalized || candidate.includes(normalized) || normalized.includes(candidate)
    })
  ) ?? null
}

async function matchCountry(label: string) {
  if (!label) return null
  return prisma.country.findFirst({
    where: { name: { equals: label, mode: 'insensitive' } },
    select: { id: true, name: true },
  })
}

async function matchRite(label: string) {
  const normalized = normalize(label)
  return prisma.rite.findFirst({
    where: normalized.includes('latin') || normalized.includes('catholic')
      ? { type: 'latin' }
      : { name: { contains: label, mode: 'insensitive' } },
    select: { id: true, name: true },
  })
}

async function matchSee(qid: string | null, label: string) {
  if (qid) {
    const byQid = await prisma.see.findUnique({
      where: { wikidataId: qid },
      select: { id: true, name: true },
    })
    if (byQid) return byQid
  }

  const stripped = stripDiocesePrefix(label)
  if (!stripped) return null
  return prisma.see.findFirst({
    where: { name: { equals: stripped, mode: 'insensitive' } },
    select: { id: true, name: true },
  })
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '')
}
