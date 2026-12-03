import type { DataReview } from '@prisma/client'
import prisma from '@/lib/prisma'
import { EMERITUS_ROLES, toEmeritusRole } from '@/lib/utils/roles'
import { formatName } from '@/lib/utils/formatName'
import { formatSeeName, type SeeTypeLike } from '@/lib/utils/formatSeeName'
import { fetchChRecord, fetchWdRecord, chBishopUrl, type ChEvent, type ChRecord, type WdRecord } from './sources'
import { CAREER_HISTORY_CHECK, type FixCreateAssignment, type FixUpdate, type ResearchEvidence, type ReviewResearch } from './types'
import { researchCareer } from './career'

type Confidence = ReviewResearch['confidence']

interface SeeInfo { id: string; name: string; seeType: SeeTypeLike; namePrefixOverride: string | null; wikidataId: string | null }
interface AssignmentInfo {
  id: string; role: string; startDate: Date; endDate: Date | null; endReason: string | null; isCurrent: boolean; see: SeeInfo
}

interface Ending {
  date: string
  reason: string
  /** What the source says, for the summary */
  text: string
}

// ─── Formatting ───────────────────────────────────────────────────────────────

const day = (d: Date) => d.toISOString().slice(0, 10)
const roleLabel = (role: string) => role.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
const seeLabel = (s: SeeInfo) => formatSeeName(s.name, s.seeType, s.namePrefixOverride)

function assignmentLabel(a: AssignmentInfo): string {
  const end = a.endDate ? a.endDate.getUTCFullYear() : a.isCurrent ? 'present' : '?'
  return `${roleLabel(a.role)}, ${seeLabel(a.see)} (${a.startDate.getUTCFullYear()}–${end})`
}

function prettyDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
}

// ─── Matching ─────────────────────────────────────────────────────────────────

function norm(s: string): string {
  return s
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\bsaint\b/g, 'st').replace(/\bst\./g, 'st')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// CH disambiguates with suffixes ("Portland in Oregon", "Stamford (Ukrainian)")
// that our See.name leaves out, so compare on the leading place name.
function seeNamesMatch(chName: string, ourName: string): boolean {
  const strip = (s: string) => norm(s.replace(/\(.*?\)/g, ''))
  const ch = strip(chName)
  const ours = strip(ourName)
  return ch === ours || ch.startsWith(`${ours} in `) || ours.startsWith(`${ch} in `)
}

function titleMatchesRole(title: string, role: string): boolean {
  const t = title.toLowerCase()
  const auxOrCoadj = t.includes('auxiliary') || t.includes('coadjutor')
  switch (role) {
    case 'auxiliary': return t.includes('auxiliary')
    case 'coadjutor': return t.includes('coadjutor')
    case 'apostolic_administrator': return t.includes('apostolic administrator')
    case 'archbishop': return t.includes('archbishop') && !auxOrCoadj
    case 'diocesan_bishop': case 'ordinary': case 'bishop': return t.includes('bishop') && !auxOrCoadj
    default: return true
  }
}

const isNewPostEvent = (ev: ChEvent) =>
  /appointed|succeeded|elected/i.test(ev.event) &&
  !/titular|apostolic administrator|ordained/i.test(`${ev.title} ${ev.event}`)

function chEnding(a: AssignmentInfo, ch: ChRecord): Ending | null {
  const start = day(a.startDate)
  for (const ev of ch.events) {
    if (!ev.date || ev.date <= start) continue
    const e = ev.event.toLowerCase()
    const sameSee = ev.sees.some(s => seeNamesMatch(s, a.see.name))
    const samePost = sameSee && titleMatchesRole(ev.title, a.role)

    if (/died/.test(e)) return { date: ev.date, reason: 'died', text: `died on ${prettyDate(ev.date)}` }
    if (samePost) {
      const reason = /retir/.test(e) ? 'retired' : /resign/.test(e) ? 'resigned' : /removed|deposed/.test(e) ? 'removed' : null
      if (reason) return { date: ev.date, reason, text: `${ev.event.toLowerCase()} as ${ev.title.split(',')[0]} on ${prettyDate(ev.date)}` }
      continue
    }
    if (isNewPostEvent(ev)) {
      const reason = a.role === 'coadjutor' && sameSee && /succeeded/i.test(ev.event)
        ? 'succeeded'
        : a.role === 'auxiliary' ? 'appointed_elsewhere' : 'transferred'
      return { date: ev.date, reason, text: `was ${ev.event.toLowerCase()} ${ev.title.split(',')[0]} on ${prettyDate(ev.date)}` }
    }
  }
  return null
}

function chHasPost(a: AssignmentInfo, ch: ChRecord): boolean {
  return ch.events.some(ev => ev.sees.some(s => seeNamesMatch(s, a.see.name)) && titleMatchesRole(ev.title, a.role))
}

/** The Wikidata position matching this assignment, if any: same see, start within two years. */
function wdPosition(a: AssignmentInfo, wd: WdRecord) {
  if (!a.see.wikidataId) return null
  const start = a.startDate.getTime()
  const candidates = wd.positions.filter(p => {
    if (p.seeQid !== a.see.wikidataId) return false
    const label = (p.positionQid && wd.labels[p.positionQid] || '').toLowerCase()
    if (a.role === 'auxiliary' ? !label.includes('auxiliary') : label.includes('auxiliary')) return false
    return !p.start || Math.abs(new Date(`${p.start}T00:00:00Z`).getTime() - start) < 2 * 365 * 86400000
  })
  return candidates[0] ?? null
}

// ─── Evidence ─────────────────────────────────────────────────────────────────

function chEvidence(ch: ChRecord): ResearchEvidence {
  return {
    source: 'catholic-hierarchy',
    url: ch.url,
    lines: ch.events
      .filter(ev => ev.date)
      .map(ev => `${ev.date}${ev.approximate ? ' (approx.)' : ''} · ${ev.event}${ev.title && ev.title !== ev.event ? ` · ${ev.title}` : ''}`),
  }
}

function wdEvidence(wd: WdRecord): ResearchEvidence {
  return {
    source: 'wikidata',
    url: wd.url,
    lines: wd.positions.map(p => {
      const position = p.positionQid ? wd.labels[p.positionQid] ?? p.positionQid : 'position'
      const see = p.seeQid ? ` — ${wd.labels[p.seeQid] ?? p.seeQid}` : ''
      return `${position}${see} · ${p.start ?? '?'} – ${p.end ?? 'present'}`
    }),
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const CONFIDENCE_RANK: Record<Confidence, number> = { HIGH: 2, MEDIUM: 1, LOW: 0 }

export async function researchReview(review: DataReview): Promise<ReviewResearch> {
  if (!review.entityId || (review.entityType !== 'PERSON' && review.entityType !== 'ASSIGNMENT')) {
    throw new Error('Research is available for bishop and assignment reviews only')
  }
  if (review.sourceId === CAREER_HISTORY_CHECK && review.entityType === 'PERSON') {
    return (await researchCareer(review.entityId)).research
  }

  let personId = review.entityId
  let targetIds: string[] | null = null
  if (review.entityType === 'ASSIGNMENT') {
    const a = await prisma.assignment.findUnique({ where: { id: review.entityId }, select: { personId: true } })
    if (!a) throw new Error('The assignment for this review no longer exists')
    personId = a.personId
    targetIds = [review.entityId]
  }

  const person = await prisma.person.findUnique({
    where: { id: personId },
    select: {
      firstName: true, middleName: true, lastName: true, suffix: true, dateOfDeath: true,
      wikidataId: true, catholicHierarchyId: true,
      assignments: {
        select: {
          id: true, role: true, startDate: true, endDate: true, endReason: true, isCurrent: true,
          see: { select: { id: true, name: true, seeType: true, namePrefixOverride: true, wikidataId: true } },
        },
        orderBy: { startDate: 'asc' },
      },
    },
  })
  if (!person) throw new Error('The bishop for this review no longer exists')
  const name = formatName(person, { honorific: false })

  // Posts to research: the flagged assignment, or every open non-emeritus post.
  const targets = person.assignments.filter(a =>
    targetIds
      ? targetIds.includes(a.id)
      : (a.isCurrent || !a.endDate) && !EMERITUS_ROLES.includes(a.role) && a.see.seeType !== 'TITULAR_SEE',
  )

  const [chResult, wdResult] = await Promise.allSettled([
    person.catholicHierarchyId ? fetchChRecord(person.catholicHierarchyId) : Promise.reject(new Error('No Catholic-Hierarchy ID on file')),
    person.wikidataId ? fetchWdRecord(person.wikidataId) : Promise.reject(new Error('No Wikidata ID on file')),
  ])
  const ch = chResult.status === 'fulfilled' ? chResult.value : null
  const wd = wdResult.status === 'fulfilled' ? wdResult.value : null

  const evidence: ResearchEvidence[] = [
    ch ? chEvidence(ch) : {
      source: 'catholic-hierarchy', lines: [],
      url: person.catholicHierarchyId ? chBishopUrl(person.catholicHierarchyId) : 'https://www.catholic-hierarchy.org',
      error: chResult.status === 'rejected' ? String(chResult.reason?.message ?? chResult.reason) : undefined,
    },
    wd ? wdEvidence(wd) : {
      source: 'wikidata', lines: [],
      url: person.wikidataId ? `https://www.wikidata.org/wiki/${person.wikidataId}` : 'https://www.wikidata.org',
      error: wdResult.status === 'rejected' ? String(wdResult.reason?.message ?? wdResult.reason) : undefined,
    },
  ]

  const updates: FixUpdate[] = []
  const creates: FixCreateAssignment[] = []
  const sentences: string[] = []
  let confidence = 'HIGH' as Confidence
  const lower = (c: Confidence) => { if (CONFIDENCE_RANK[c] < CONFIDENCE_RANK[confidence]) confidence = c }

  for (const a of targets) {
    const label = assignmentLabel(a)
    const chEnd = ch ? chEnding(a, ch) : null
    const wdPos = wd ? wdPosition(a, wd) : null
    const wdEnd = wdPos?.end ?? null

    let ending: { date: string; reason: string } | null = null
    if (chEnd && wdEnd) {
      const daysApart = Math.abs(new Date(chEnd.date).getTime() - new Date(wdEnd).getTime()) / 86400000
      ending = chEnd
      if (daysApart === 0) {
        sentences.push(`Catholic-Hierarchy and Wikidata agree: ${name} ${chEnd.text} (${label}).`)
      } else {
        lower(daysApart <= 7 ? 'MEDIUM' : 'LOW')
        sentences.push(`Catholic-Hierarchy says ${name} ${chEnd.text}; Wikidata gives ${prettyDate(wdEnd)} (${label}). Using Catholic-Hierarchy's date.`)
      }
    } else if (chEnd) {
      // Wikidata often lags on end dates, so its silence doesn't contradict CH (which cites the Bollettino).
      lower('MEDIUM')
      ending = chEnd
      sentences.push(`Catholic-Hierarchy says ${name} ${chEnd.text} (${label})${wdPos ? '; Wikidata hasn\'t recorded an end date yet' : ''}.`)
    } else if (wdEnd) {
      lower(wdPos?.endIsExact ? 'MEDIUM' : 'LOW')
      ending = { date: wdEnd, reason: person.dateOfDeath && day(person.dateOfDeath) === wdEnd ? 'died' : 'retired' }
      sentences.push(`Wikidata ends ${name}'s post (${label}) on ${prettyDate(wdEnd)}; Catholic-Hierarchy shows no end. The end reason is a guess — check it.`)
    } else if (ch && !chHasPost(a, ch)) {
      lower('LOW')
      sentences.push(`Catholic-Hierarchy has no record of ${name} as ${label}. This assignment may be linked to the wrong see — check it in the record editor below.`)
    } else {
      lower('MEDIUM')
      sentences.push(`${ch && wd ? 'Both sources' : ch ? 'Catholic-Hierarchy' : wd ? 'Wikidata' : 'Neither source'} ${ch || wd ? 'still list' : 'could be checked for'} ${label}${ch || wd ? ' as current' : ''}.`)
    }

    if (!ending) continue
    if (a.isCurrent) updates.push({ entityId: a.id, label, field: 'isCurrent', from: 'true', to: 'false', include: true })
    if (!a.endDate || day(a.endDate) !== ending.date) {
      updates.push({ entityId: a.id, label, field: 'endDate', from: a.endDate ? day(a.endDate) : null, to: ending.date, include: true })
    }
    if (a.endReason !== ending.reason) {
      updates.push({ entityId: a.id, label, field: 'endReason', from: a.endReason, to: ending.reason, include: true })
    }

    const emeritusRole = (ending.reason === 'retired' || ending.reason === 'resigned') ? toEmeritusRole(a.role) : null
    const hasEmeritus = person.assignments.some(x => x.role === emeritusRole && x.see.id === a.see.id)
    if (emeritusRole && !hasEmeritus) {
      creates.push({
        label: `${roleLabel(emeritusRole)}, ${seeLabel(a.see)} (from ${ending.date})`,
        personId, seeId: a.see.id, seeName: seeLabel(a.see), role: emeritusRole,
        startDate: ending.date, startReason: 'retired', isCurrent: !person.dateOfDeath, include: true,
      })
    }
  }

  if (!targets.length) sentences.push(`${name} has no open posts left to check — this may already be resolved.`)
  if (!ch && !wd) lower('LOW')

  const hasFix = updates.length > 0 || creates.length > 0
  if (!hasFix && ch && wd && targets.length && confidence !== 'LOW') {
    sentences.push('Nothing to change — if the sources are right, reject this review.')
  }

  return {
    researchedAt: new Date().toISOString(),
    confidence,
    summary: sentences.join(' '),
    evidence,
    fix: hasFix ? { updates, creates } : null,
  }
}
