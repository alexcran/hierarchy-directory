import prisma from '@/lib/prisma'
import { EMERITUS_ROLES, convertElectRole, toEmeritusRole } from '@/lib/utils/roles'
import { formatName } from '@/lib/utils/formatName'
import { formatAssignmentTitle, formatTitularTitle } from '@/lib/utils/formatTitle'
import type { SeeTypeLike } from '@/lib/utils/formatSeeName'
import { chBishopUrl, fetchChRecord, type ChEvent, type ChRecord } from './sources'
import type { FixCreateAssignment, FixNewSee, FixUpdate, ResearchEvidence, ReviewResearch } from './types'

// Rebuilds a bishop's career from his Catholic-Hierarchy page and compares it
// with his assignments: missing posts (Vatican, nunciatures, foreign sees) to
// create, titular sees to attach, and dates/end reasons that disagree.

// ─── Positions from CH events ─────────────────────────────────────────────────

interface ChPosition {
  code: string
  /** See name to match/create, e.g. "Saint Louis", "Congregation for Bishops" */
  seeName: string
  /** Full CH title without the location tail, e.g. "Secretary of the Congregation for Bishops" */
  title: string
  /** True when CH's title carries a US location ("…, Missouri, USA") */
  isUS: boolean
  /** State/region named in the title, used to break ties between same-named sees */
  region: string | null
  /** Text in parentheses on the CH link, e.g. "Ruthenian" — marks Eastern sees */
  riteMarker: string | null
  role: string
  /** Set when our role vocabulary can't express the title */
  titleOverride: string | null
  newSeeType: FixNewSee['seeType']
  start: string
  startApproximate: boolean
  installed: string | null
  end: string | null
  endReason: string | null
  /** True when CH records the end itself (retired/resigned/died…); false when inferred from a later appointment */
  endExplicit: boolean
  titular: { name: string; archbishop: boolean } | null
}

const POSITION_EVENTS = /^(appointed|succeeded|elected|transferred)$/i
const END_EVENTS: Record<string, string> = { retired: 'retired', resigned: 'resigned', died: 'died', removed: 'removed', ceased: 'other' }

function stripLocation(title: string, code: string): string {
  // Vatican bodies and institutes can have commas in their names; keep those whole.
  if (code.startsWith('dx') || code.startsWith('dq')) return title.trim()
  // "Archbishop of Saint Louis, Missouri, USA" → "Archbishop of Saint Louis";
  // "Superior of Turks and Caicos, Antilles" → "Superior of Turks and Caicos"
  return title.split(',')[0].trim()
}

function classify(ev: ChEvent, link: { name: string; code: string }): Omit<ChPosition, 'start' | 'startApproximate' | 'installed' | 'end' | 'endReason' | 'endExplicit' | 'titular'> | null {
  const title = stripLocation(ev.title, link.code)
  const head = title.split(/ of | to /)[0].trim().toLowerCase()
  const afterOf = title.replace(/^.*? (?:of|to) (?:the )?/, '').trim()
  const isUS = /USA$/.test(ev.title)
  const region = isUS ? ev.title.match(/,\s*([^,]+),\s*USA$/)?.[1]?.trim() ?? null : null
  const riteMarker = link.name.match(/\(([^)]+)\)/)?.[1] ?? null
  const base = { code: link.code, title, isUS, region, riteMarker }

  // Memberships, administrations, and a personal archiepiscopal rank aren't posts of their own
  // (and must not "end" the diocese he still holds).
  if (/^member\b/.test(head) || /administrator$/.test(head) || /personal title/.test(head)) return null

  // Diplomatic posts first — CH files nunciatures under dx… codes too.
  if (/nuncio|delegate|internuncio/.test(head)) {
    return {
      ...base, seeName: afterOf.replace(/\s*\{.*\}\s*$/, ''), role: 'apostolic_nuncio',
      titleOverride: head === 'apostolic nuncio' ? null : title, newSeeType: 'NUNCIATURE',
    }
  }
  if (/observer|representative/.test(head)) {
    return { ...base, seeName: afterOf, role: 'other', titleOverride: title, newSeeType: 'VATICAN_ENTITY' }
  }

  if (link.code.startsWith('dx') || link.code.startsWith('dq')) {
    // Vatican body (dx) or a papal appointment to an order/institute (dq, e.g. Patron of the Order of Malta)
    const role = head === 'prefect' ? 'curial_prefect'
      : head === 'secretary' ? 'curial_secretary'
      : head === 'president' ? 'curial_president'
      : head === 'archpriest' ? 'archpriest'
      : 'other'
    return { ...base, seeName: afterOf, role, titleOverride: role === 'other' ? title : null, newSeeType: 'VATICAN_ENTITY' }
  }

  const seeName = link.name
  if (head === 'auxiliary bishop') return { ...base, seeName, role: 'auxiliary', titleOverride: null, newSeeType: 'DIOCESE' }
  if (head.startsWith('coadjutor')) {
    return { ...base, seeName, role: 'coadjutor', titleOverride: null, newSeeType: head.includes('archbishop') ? 'ARCHDIOCESE' : 'DIOCESE' }
  }
  if (head === 'archbishop' || head === 'archeparch') {
    return { ...base, seeName, role: 'archbishop', titleOverride: null, newSeeType: head === 'archeparch' ? 'ARCHEPARCHY' : 'ARCHDIOCESE' }
  }
  if (head === 'bishop' || head === 'eparch') {
    return { ...base, seeName, role: 'diocesan_bishop', titleOverride: null, newSeeType: head === 'eparch' ? 'EPARCHY' : 'DIOCESE' }
  }
  if (head === 'prelate' || head === 'territorial prelate') {
    return { ...base, seeName, role: 'diocesan_bishop', titleOverride: title, newSeeType: 'TERRITORIAL_PRELATURE' }
  }
  if (head === 'vicar apostolic' || head === 'apostolic vicar') {
    return { ...base, seeName, role: 'diocesan_bishop', titleOverride: title, newSeeType: 'APOSTOLIC_VICARIATE' }
  }
  // Anything else (mission superior, military vicar, …): keep CH's wording.
  return { ...base, seeName, role: 'other', titleOverride: title, newSeeType: 'DIOCESE' }
}

// Posts held alongside others rather than replacing them.
const isConcurrent = (p: Pick<ChPosition, 'code' | 'title'>) =>
  p.code === 'dxcoc' /* Secretary of the College of Cardinals — ex officio with the Congregation for Bishops */ ||
  /^superior\b/i.test(p.title)

export function positionsFromEvents(events: ChEvent[]): ChPosition[] {
  const positions: ChPosition[] = []
  const titulars: { date: string; name: string; archbishop: boolean }[] = []
  const open = () => positions.filter(p => !p.end)
  let lastNuncioStart: string | null = null

  for (const ev of events) {
    if (!ev.date) continue
    const e = ev.event.toLowerCase()
    const link = ev.seeLinks[0]

    if (POSITION_EVENTS.test(ev.event) && link) {
      if (link.code.startsWith('d1')) continue // Roman title church — part of the cardinalate
      if (/^d[2-9]/.test(link.code)) { // titular see (d2…, d3…)
        titulars.push({ date: ev.date, name: link.name, archbishop: /^titular archbishop/i.test(ev.title) })
        continue
      }
      if (link.code.startsWith('dq') && e !== 'appointed') continue // elected by his order, not a papal act
      const cls = classify(ev, link)
      if (!cls) continue
      // A nuncio named to another country within a year of his last nunciature is
      // accredited there as well; after a longer gap it's a transfer.
      const addedCountry = cls.role === 'apostolic_nuncio' && !!lastNuncioStart && daysBetween(lastNuncioStart, ev.date) <= 365
      if (cls.role === 'apostolic_nuncio') lastNuncioStart = ev.date
      // A new post ends earlier posts — except concurrent ones and posts begun the same day.
      if (!isConcurrent(cls)) {
        for (const q of open()) {
          if (q.start >= ev.date) continue // posts begun the same day run together
          if (addedCountry && q.role === 'apostolic_nuncio' && q.code !== link.code) continue
          const succeeded = q.role === 'coadjutor' && q.code === link.code
          q.end = ev.date
          q.endReason = succeeded ? 'succeeded' : q.role === 'auxiliary' ? 'appointed_elsewhere' : 'transferred'
          q.endExplicit = false
        }
      }
      positions.push({
        ...cls, start: ev.date, startApproximate: ev.approximate, installed: null,
        end: null, endReason: null, endExplicit: false, titular: null,
      })
      continue
    }

    if (e === 'installed' && link) {
      const p = [...positions].reverse().find(x => x.code === link.code && !x.installed)
      if (p) p.installed = ev.date
      continue
    }

    if (e === 'confirmed' && link) {
      // Confirmed in office by a new pope: the "Ceased" at the sede vacante wasn't a real end.
      const p = [...positions].reverse().find(x => x.code === link.code && x.endReason === 'other')
      if (p) { p.end = null; p.endReason = null; p.endExplicit = false }
      continue
    }

    const reason = END_EVENTS[e]
    if (reason) {
      const targets = e === 'died' ? open() : open().filter(p => link && p.code === link.code)
      for (const p of targets) { p.end = ev.date; p.endReason = reason; p.endExplicit = true }
    }
  }

  // A titular see is granted with the post that starts the same day (else the post held then).
  // A titular see given on the day a post ended belongs to the retirement (the pre-1970
  // practice for retired bishops), not to the post — leave those unattached.
  for (const t of titulars) {
    const holder = positions.find(p => p.start === t.date && p.role !== 'diocesan_bishop' && p.role !== 'archbishop')
      ?? positions.filter(p => p.start <= t.date && (!p.end || p.end > t.date)).pop()
    if (holder && !holder.titular) holder.titular = { name: t.name, archbishop: t.archbishop }
  }
  return positions
}

// ─── Matching to our records ──────────────────────────────────────────────────

function norm(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\(.*?\)/g, '').replace(/\bsaint\b/g, 'st').replace(/\bst\./g, 'st')
    .replace(/[^a-z0-9]+/g, ' ').trim()
}

function namesMatch(a: string, b: string): boolean {
  const x = norm(a), y = norm(b)
  return x === y || x.startsWith(`${y} in `) || y.startsWith(`${x} in `)
}

const ORDINARY = ['diocesan_bishop', 'ordinary', 'bishop', 'archbishop']
const roleClass = (role: string) => {
  const r = convertElectRole(role)
  return ORDINARY.includes(r) ? 'ordinary' : r === 'auxiliary_bishop_elect' ? 'auxiliary' : r
}
const EASTERN_TYPES = ['EPARCHY', 'ARCHEPARCHY']

type SeeRow = { id: string; name: string; seeType: SeeTypeLike; namePrefixOverride: string | null; stateRegion: string | null; catholicHierarchyId: string | null; scope: string }

/** Finds our See for a CH position: by stored CH code, else by name (ties broken by rite marker and state). */
function resolveSee(p: ChPosition, sees: SeeRow[]): SeeRow | null {
  const byCode = sees.find(s => s.catholicHierarchyId === p.code)
  if (byCode) return byCode
  // CH names the US ordinariates differently ("United States of America, Military").
  if (/military/i.test(p.seeName) && /united states/i.test(p.title)) {
    return sees.find(s => s.seeType === 'MILITARY_ORDINARIATE') ?? null
  }
  if (/chair of (saint|st\.?) peter/i.test(p.title)) {
    return sees.find(s => s.seeType === 'PERSONAL_ORDINARIATE') ?? null
  }
  let candidates = sees.filter(s => !s.catholicHierarchyId && namesMatch(s.name, p.seeName))
  if (p.newSeeType === 'VATICAN_ENTITY' || p.newSeeType === 'NUNCIATURE') {
    candidates = candidates.filter(s => s.seeType === p.newSeeType)
  }
  if (candidates.length > 1) {
    const eastern = candidates.filter(s => EASTERN_TYPES.includes(s.seeType))
    candidates = p.riteMarker ? eastern : candidates.filter(s => !EASTERN_TYPES.includes(s.seeType))
  }
  if (candidates.length > 1 && p.region) {
    candidates = candidates.filter(s => s.stateRegion && norm(s.stateRegion) === norm(p.region!))
  }
  if (candidates.length === 1) return candidates[0]
  if (candidates.length > 1 || !p.isUS) return null

  // Fallback for older or compound names of the same see: "Boise City" → Boise,
  // "Juneau" → Anchorage-Juneau, "Great Falls" → Great Falls–Billings, "Saint Paul" → Saint Paul and Minneapolis.
  const loose = (s: string) => norm(s).replace(/ city$/, '')
  const parts = (s: string) => s.split(/\s*[-–]\s*|\s+and\s+/).map(loose)
  const target = loose(p.seeName)
  const fallback = sees.filter(s => s.scope === 'COVERED' && (loose(s.name) === target || parts(s.name).includes(target)))
  return fallback.length === 1 ? fallback[0] : null
}

const day = (d: Date) => d.toISOString().slice(0, 10)
const daysBetween = (a: string, b: string) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 86400000

export interface CareerResult {
  research: ReviewResearch
  /** CH codes confirmed for existing sees (exact one-to-one name match) — safe to store */
  seeCodes: { seeId: string; code: string }[]
}

export async function researchCareer(personId: string, prefetched?: ChRecord): Promise<CareerResult> {
  const person = await prisma.person.findUnique({
    where: { id: personId },
    select: {
      firstName: true, middleName: true, lastName: true, suffix: true, dateOfDeath: true, catholicHierarchyId: true,
      assignments: {
        select: {
          id: true, role: true, titleOverride: true, startDate: true, installedDate: true, endDate: true,
          endReason: true, isCurrent: true, titularSee: true, titularArchbishop: true, seeId: true,
          see: { select: { id: true, name: true, seeType: true, namePrefixOverride: true } },
        },
        orderBy: { startDate: 'asc' },
      },
    },
  })
  if (!person) throw new Error('Bishop not found')
  if (!person.catholicHierarchyId) throw new Error('No Catholic-Hierarchy ID on file')
  const name = formatName(person, { honorific: false })

  const [ch, sees] = await Promise.all([
    prefetched ?? fetchChRecord(person.catholicHierarchyId),
    prisma.see.findMany({ select: { id: true, name: true, seeType: true, namePrefixOverride: true, stateRegion: true, catholicHierarchyId: true, scope: true } }),
  ])
  const positions = positionsFromEvents(ch.events)

  const ours = person.assignments.filter(a => !EMERITUS_ROLES.includes(a.role) && a.role !== 'apostolic_administrator')
  const matched = new Set<string>()
  const updates: FixUpdate[] = []
  const creates: FixCreateAssignment[] = []
  const notes: string[] = []
  const seeCodes: { seeId: string; code: string }[] = []
  let inferred = false

  for (const p of positions) {
    const see = resolveSee(p, sees)
    if (see && !see.catholicHierarchyId && see.scope === 'COVERED') seeCodes.push({ seeId: see.id, code: p.code })

    const asg = see
      ? ours
          .filter(a => !matched.has(a.id) && a.seeId === see.id && roleClass(a.role) === roleClass(p.role) && daysBetween(day(a.startDate), p.start) <= 400)
          .sort((x, y) => daysBetween(day(x.startDate), p.start) - daysBetween(day(y.startDate), p.start))[0]
      : undefined

    if (asg) {
      matched.add(asg.id)
      const label = formatAssignmentTitle({ ...asg, role: convertElectRole(asg.role) })
      const upd = (field: FixUpdate['field'], from: string | null, to: string) =>
        updates.push({ entityId: asg.id, label, field, from, to, include: true })

      if (p.titular && !asg.titularSee) {
        upd('titularSee', null, p.titular.name)
        if (p.titular.archbishop) upd('titularArchbishop', 'false', 'true')
      }
      if (!p.startApproximate && day(asg.startDate) !== p.start) upd('startDate', day(asg.startDate), p.start)
      if (p.installed && !asg.installedDate) upd('installedDate', null, p.installed)
      if (p.end && (p.endExplicit || !asg.endDate)) {
        if (asg.isCurrent) upd('isCurrent', 'true', 'false')
        if (!asg.endDate || day(asg.endDate) !== p.end) upd('endDate', asg.endDate ? day(asg.endDate) : null, p.end)
        if (p.endReason && asg.endReason !== p.endReason && (p.endExplicit || !asg.endReason)) upd('endReason', asg.endReason, p.endReason)
        if (!p.endExplicit) inferred = true
      }
      if (!p.end && asg.endDate) notes.push(`Catholic-Hierarchy still lists ${label} as current; we have it ending ${day(asg.endDate)}.`)
      continue
    }

    if (p.isUS && !see) {
      notes.push(`Couldn't match "${p.title}" (${p.start}) to one of our US sees — add it by hand if it's missing.`)
      continue
    }

    // Not in our records: propose it, on an existing see or a new Reference see.
    const newSee = see ? undefined : { name: p.seeName, seeType: p.newSeeType, chCode: p.code }
    const titleSee = see ?? { name: p.seeName, seeType: p.newSeeType as SeeTypeLike, namePrefixOverride: null }
    const title = formatAssignmentTitle({ role: p.role, titleOverride: p.titleOverride, see: titleSee })
    if (p.end && !p.endExplicit) inferred = true
    creates.push({
      label: [title, formatTitularTitle({ titularSee: p.titular?.name, titularArchbishop: p.titular?.archbishop })].filter(Boolean).join(' · '),
      personId, seeId: see?.id ?? '', seeName: see ? titleSee.name : p.seeName, newSee,
      role: p.role, titleOverride: p.titleOverride, startDate: p.start, startReason: 'appointed',
      installedDate: p.installed, endDate: p.end, endReason: p.endReason,
      titularSee: p.titular?.name ?? null, titularArchbishop: p.titular?.archbishop ?? false,
      isCurrent: !p.end && !person.dateOfDeath, include: true,
    })
  }

  // Retired from his last post with no emeritus record: add it, as the Retire button would.
  const last = positions[positions.length - 1]
  // (Emeritus titles date from 1970; earlier retirees received titular sees instead.)
  if (last?.endExplicit && (last.endReason === 'retired' || last.endReason === 'resigned') && last.end! >= '1970-01-01') {
    const see = resolveSee(last, sees)
    const emeritusRole = toEmeritusRole(last.role)
    if (see && emeritusRole && !person.assignments.some(a => a.role === emeritusRole && a.seeId === see.id)) {
      creates.push({
        label: formatAssignmentTitle({ role: emeritusRole, see }) + ` (from ${last.end})`,
        personId, seeId: see.id, seeName: see.name, role: emeritusRole, startDate: last.end!,
        startReason: 'retired', isCurrent: !person.dateOfDeath, include: true,
      })
    }
  }

  for (const a of ours) {
    if (!matched.has(a.id) && a.see.seeType !== 'TITULAR_SEE') {
      notes.push(`Not on Catholic-Hierarchy: ${formatAssignmentTitle({ ...a, role: convertElectRole(a.role) })} (from ${day(a.startDate)}) — check whether it belongs to this bishop.`)
    }
  }

  const parts: string[] = []
  if (creates.length) parts.push(`${creates.length} position${creates.length === 1 ? '' : 's'} to add`)
  const titulars = updates.filter(u => u.field === 'titularSee').length
  if (titulars) parts.push(`${titulars} titular see${titulars === 1 ? '' : 's'}`)
  const corrections = updates.filter(u => u.field !== 'titularSee' && u.field !== 'titularArchbishop').length
  if (corrections) parts.push(`${corrections} date/status correction${corrections === 1 ? '' : 's'}`)
  const summary = [
    parts.length
      ? `Compared with Catholic-Hierarchy, ${name}'s record is missing: ${parts.join(', ')}.`
      : `${name}'s assignments match Catholic-Hierarchy.`,
    inferred ? 'Some end dates are inferred from the next appointment — check them.' : '',
    ...notes,
  ].filter(Boolean).join(' ')

  const evidence: ResearchEvidence[] = [{
    source: 'catholic-hierarchy',
    url: ch.url ?? chBishopUrl(person.catholicHierarchyId),
    lines: ch.events.filter(ev => ev.date).map(ev => `${ev.date}${ev.approximate ? ' (approx.)' : ''} · ${ev.event}${ev.title && ev.title !== ev.event ? ` · ${ev.title}` : ''}`),
  }]

  const hasFix = updates.length > 0 || creates.length > 0
  return {
    research: {
      researchedAt: new Date().toISOString(),
      confidence: notes.length || inferred ? 'MEDIUM' : 'HIGH',
      summary,
      evidence,
      fix: hasFix ? { updates, creates } : null,
    },
    seeCodes,
  }
}
