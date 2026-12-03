import * as cheerio from 'cheerio'

// Server-only readers for the two external sources the review research uses.
// Both return raw, lightly-normalized facts; matching them to our records
// happens in research.ts.

const USER_AGENT = 'HierarchyDirectory/1.0 (https://hierarchy.directory; ac@alexcran.com)'

// ─── Catholic-Hierarchy.org ───────────────────────────────────────────────────

export interface ChEvent {
  /** ISO date, or null if CH gives no parseable date */
  date: string | null
  /** True when CH gives only a month or year */
  approximate: boolean
  /** e.g. "Appointed", "Retired", "Ordained Bishop", "Died" */
  event: string
  /** e.g. "Auxiliary Bishop of New York, New York, USA" */
  title: string
  /** Diocese link texts in the title cell, e.g. ["New York"] */
  sees: string[]
  /** Diocese links with their CH codes, e.g. [{ name: "New York", code: "dny" }]. Codes starting
   *  "d2" are titular sees, "d1" Roman title churches, "dx" Vatican bodies. */
  seeLinks: { name: string; code: string }[]
}

export interface ChRecord {
  url: string
  events: ChEvent[]
}

export function chBishopUrl(chId: string): string {
  return `https://www.catholic-hierarchy.org/bishop/b${chId}.html`
}

const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
}

// "8 Aug 1930" → exact; "Aug 1930" / "1930" → approximate (first of month/year)
function parseChDate(raw: string): { date: string | null; approximate: boolean } {
  const s = raw.trim()
  const full = s.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/)
  if (full && MONTHS[full[2].toLowerCase()]) {
    return { date: `${full[3]}-${MONTHS[full[2].toLowerCase()]}-${full[1].padStart(2, '0')}`, approximate: false }
  }
  const monthYear = s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/)
  if (monthYear && MONTHS[monthYear[1].toLowerCase()]) {
    return { date: `${monthYear[2]}-${MONTHS[monthYear[1].toLowerCase()]}-01`, approximate: true }
  }
  const year = s.match(/^(\d{4})$/)
  if (year) return { date: `${year[1]}-01-01`, approximate: true }
  return { date: null, approximate: true }
}

// CH serves some pages as Windows-1252 ("Sénégal" would otherwise read "S�n�gal").
async function decodeHtml(res: Response): Promise<string> {
  const bytes = new Uint8Array(await res.arrayBuffer())
  const declared = res.headers.get('content-type')?.match(/charset=([\w-]+)/i)?.[1]
    ?? new TextDecoder('latin1').decode(bytes.slice(0, 2048)).match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1]
  if (declared && !/utf-?8/i.test(declared)) return new TextDecoder(declared).decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export async function fetchChRecord(chId: string): Promise<ChRecord> {
  const url = chBishopUrl(chId)
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, cache: 'no-store' })
  if (!res.ok) throw new Error(`Catholic-Hierarchy returned HTTP ${res.status}`)
  const $ = cheerio.load(await decodeHtml(res))

  const events: ChEvent[] = []
  $('table').each((_, table) => {
    const headers = $(table).find('th').map((__, th) => $(th).text().trim().toLowerCase()).get()
    if (!headers.includes('date') || !headers.includes('event')) return
    $(table).find('tr').slice(1).each((__, row) => {
      const cells = $(row).find('td')
      if (cells.length < 3) return
      const { date, approximate } = parseChDate($(cells[0]).text().replace(/\s+/g, ' '))
      const titleCell = $(cells[3] ?? cells[2])
      events.push({
        date,
        approximate,
        event: $(cells[2]).text().replace(/\s+/g, ' ').trim(),
        title: titleCell.text().replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim(),
        sees: titleCell.find('a[href*="/diocese/"]').map((___, a) => $(a).text().trim()).get(),
        seeLinks: titleCell.find('a[href*="/diocese/"]').map((___, a) => ({
          name: $(a).text().trim(),
          code: ($(a).attr('href') ?? '').match(/\/diocese\/([^./]+)\.html/)?.[1] ?? '',
        })).get().filter(l => l.code),
      })
    })
  })
  return { url, events }
}

// ─── Wikidata ─────────────────────────────────────────────────────────────────

export interface WdPosition {
  /** Position held, e.g. Q75178 "auxiliary bishop" */
  positionQid: string | null
  /** Jurisdiction qualifier (P642/P708/P1001) */
  seeQid: string | null
  start: string | null
  end: string | null
  /** False when the end date is only month/year precision */
  endIsExact: boolean
}

export interface WdRecord {
  url: string
  positions: WdPosition[]
  /** English labels for the position/see QIDs referenced above */
  labels: Record<string, string>
}

type WdSnak = { datavalue?: { value?: unknown } }
type WdClaim = { mainsnak?: WdSnak; qualifiers?: Record<string, WdSnak[]> }

function qualifierValue(claim: WdClaim, props: string[]): unknown {
  for (const p of props) {
    const v = claim.qualifiers?.[p]?.[0]?.datavalue?.value
    if (v !== undefined) return v
  }
  return undefined
}

function qidOf(value: unknown): string | null {
  return value && typeof value === 'object' && 'id' in value && typeof value.id === 'string' ? value.id : null
}

function timeOf(value: unknown): { date: string | null; exact: boolean } {
  if (!value || typeof value !== 'object' || !('time' in value) || typeof value.time !== 'string') return { date: null, exact: false }
  const m = value.time.match(/^\+?(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return { date: null, exact: false }
  const precision = 'precision' in value && typeof value.precision === 'number' ? value.precision : 11
  // Wikidata stores month/year precision with 00 day/month parts
  const date = `${m[1]}-${m[2] === '00' ? '01' : m[2]}-${m[3] === '00' ? '01' : m[3]}`
  return { date, exact: precision >= 11 }
}

async function wikidataJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, cache: 'no-store' })
  if (!res.ok) throw new Error(`Wikidata returned HTTP ${res.status}`)
  return res.json() as Promise<T>
}

export async function fetchWdRecord(qid: string): Promise<WdRecord> {
  const data = await wikidataJson<{ entities: Record<string, { claims?: Record<string, WdClaim[]> }> }>(
    `https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`,
  )
  const entity = Object.values(data.entities)[0]
  const positions: WdPosition[] = (entity?.claims?.P39 ?? []).map(claim => {
    const end = timeOf(qualifierValue(claim, ['P582']))
    return {
      positionQid: qidOf(claim.mainsnak?.datavalue?.value),
      seeQid: qidOf(qualifierValue(claim, ['P642', 'P708', 'P1001'])),
      start: timeOf(qualifierValue(claim, ['P580'])).date,
      end: end.date,
      endIsExact: end.exact,
    }
  })

  const ids = Array.from(new Set(positions.flatMap(p => [p.positionQid, p.seeQid]).filter((x): x is string => !!x))).slice(0, 50)
  const labels: Record<string, string> = {}
  if (ids.length) {
    const labelData = await wikidataJson<{ entities: Record<string, { labels?: { en?: { value: string } } }> }>(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels&languages=en&ids=${ids.join('|')}`,
    )
    for (const [id, e] of Object.entries(labelData.entities)) labels[id] = e.labels?.en?.value ?? id
  }
  return { url: `https://www.wikidata.org/wiki/${qid}`, positions, labels }
}
