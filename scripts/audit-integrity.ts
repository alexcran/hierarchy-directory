/**
 * Integrity audit — checks the database against itself (no external sources)
 * and files findings as DataReview rows with source "integrity-audit".
 *
 * Fixable findings are filed as FIELD_DISCREPANCY reviews on single scalar
 * fields so approving them auto-applies. A fix that touches several fields of
 * one assignment (e.g. closing it: isCurrent + endDate + endReason) is filed as
 * one batch, so "Approve all" applies the whole fix. Findings that need human
 * judgment are filed as DATA_INTEGRITY reviews and change nothing on approve.
 *
 * Re-runnable: a finding is skipped if a review with the same target
 * (entity + field + suggested value, or entity + check for DATA_INTEGRITY)
 * already exists in any status, so rejected findings are not re-raised.
 *
 * Usage: npx tsx scripts/audit-integrity.ts [--dry-run]
 */

import { config } from 'dotenv'
config({ path: '.env.local' })
config()
import { PrismaClient, type ReviewConfidence, type ReviewEntityType, type ReviewType } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { EMERITUS_ROLES, EPISCOPAL_APPOINTMENT_ROLES } from '../src/lib/utils/roles'
import { getPopeForDate, PAPAL_REIGNS } from '../src/lib/utils/papalReigns'
import { formatName } from '../src/lib/utils/formatName'
import { formatSeeName, ARCHBISHOP_TIER_SEE_TYPES } from '../src/lib/utils/formatSeeName'

const prisma = new PrismaClient({ adapter: new PrismaPg(process.env.DATABASE_URL!) })
const dryRun = process.argv.includes('--dry-run')

const SOURCE = 'integrity-audit'
const RUN_DATE = new Date().toISOString().slice(0, 10)
const TODAY = new Date(`${RUN_DATE}T00:00:00Z`)
// Bishops submit their resignation at 75 and it is usually accepted within a
// year or two; still in office at 78 almost always means the retirement is missing.
const UNRECORDED_RETIREMENT_AGE = 78
const FIRST_COVERED_REIGN_START = PAPAL_REIGNS[0].start

// Same-see role an emeritus assignment retires from.
const EMERITUS_PREDECESSOR_ROLES: Record<string, string[]> = {
  bishop_emeritus: ['diocesan_bishop', 'ordinary', 'bishop', 'archbishop'],
  archbishop_emeritus: ['archbishop', 'diocesan_bishop', 'ordinary'],
  auxiliary_emeritus: ['auxiliary'],
  coadjutor_emeritus: ['coadjutor'],
}
// Same role at two different sees, both current: the earlier one is an unclosed transfer.
const TRANSFER_ROLES = ['diocesan_bishop', 'archbishop']
// Name prefixes that formatSeeName already generates from seeType. Other types
// (ordinariates, Vatican entities, Holy See) store their full name on purpose.
const PREFIXED_SEE_TYPES = ['DIOCESE', 'ARCHDIOCESE', 'EPARCHY', 'ARCHEPARCHY', 'TERRITORIAL_PRELATURE', 'APOSTOLIC_VICARIATE', 'TITULAR_SEE']
const GENERATED_PREFIX = /^(arch)?(diocese|eparchy)\s+(of|for)\s+|^(territorial\s+)?prelature\s+of\s+|^apostolic\s+vicariate\s+of\s+|^titular\s+see\s+of\s+/i

// ─── Types ────────────────────────────────────────────────────────────────────

interface Draft {
  check: string
  reviewType: ReviewType
  entityType: ReviewEntityType
  entityId: string
  field?: string
  currentValue?: string | null
  suggestedValue?: string | null
  confidence: ReviewConfidence
  agentNotes: string
  batchId?: string
}

type SeeRow = { id: string; name: string; seeType: string; namePrefixOverride: string | null; isMetropolitan: boolean; scope?: string }
type AssignmentRow = {
  id: string
  seeId: string
  role: string
  startDate: Date
  installedDate: Date | null
  endDate: Date | null
  startReason: string
  endReason: string | null
  appointingPope: string | null
  isCurrent: boolean
  see: SeeRow
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null)
const seeLabel = (s: SeeRow) => formatSeeName(s.name, s.seeType as never, s.namePrefixOverride)
const roleLabel = (role: string) => role.replace(/_/g, ' ')
const describe = (a: AssignmentRow) =>
  `${roleLabel(a.role)} of ${seeLabel(a.see)} (${day(a.startDate)} – ${day(a.endDate) ?? (a.isCurrent ? 'present' : 'no end date')})`

function ageOn(dob: Date, on: Date): number {
  let age = on.getUTCFullYear() - dob.getUTCFullYear()
  const m = on.getUTCMonth() - dob.getUTCMonth()
  if (m < 0 || (m === 0 && on.getUTCDate() < dob.getUTCDate())) age--
  return age
}

/**
 * Drafts the field reviews that close an assignment. Only fields that actually
 * need to change get a review; they share one batch so they apply together.
 */
function closeAssignment(
  check: string,
  a: AssignmentRow,
  endDate: Date,
  endReason: string,
  confidence: ReviewConfidence,
  why: string,
): Draft[] {
  const base = { check, reviewType: 'FIELD_DISCREPANCY' as const, entityType: 'ASSIGNMENT' as const, entityId: a.id, confidence, batchId: `${SOURCE}:${check}:${a.id}` }
  const drafts: Draft[] = []
  if (a.isCurrent) {
    drafts.push({ ...base, field: 'isCurrent', currentValue: 'true', suggestedValue: 'false', agentNotes: `${why}\n\nMark this assignment as no longer current.` })
  }
  if (!a.endDate) {
    drafts.push({ ...base, field: 'endDate', currentValue: null, suggestedValue: day(endDate), agentNotes: `${why}\n\nSet the end date to ${day(endDate)}.` })
  }
  if (!a.endReason) {
    drafts.push({ ...base, field: 'endReason', currentValue: null, suggestedValue: endReason, agentNotes: `${why}\n\nSet the end reason to "${endReason}".` })
  }
  // A single-review fix doesn't need a batch.
  if (drafts.length === 1) delete drafts[0].batchId
  return drafts
}

// ─── Checks ───────────────────────────────────────────────────────────────────

function auditAssignment(person: string, a: AssignmentRow): Draft[] {
  const drafts: Draft[] = []
  const at = `${person}: ${describe(a)}`

  // Date ordering
  if (a.endDate && a.endDate < a.startDate) {
    drafts.push({
      check: 'date-order-end', reviewType: 'DATA_INTEGRITY', entityType: 'ASSIGNMENT', entityId: a.id, confidence: 'HIGH',
      agentNotes: `${at}\n\nEnd date ${day(a.endDate)} is before start date ${day(a.startDate)}. One of the two dates is wrong.`,
    })
  }
  if (a.installedDate && a.installedDate < a.startDate) {
    drafts.push({
      check: 'date-order-installed', reviewType: 'DATA_INTEGRITY', entityType: 'ASSIGNMENT', entityId: a.id, confidence: 'MEDIUM',
      agentNotes: `${at}\n\nInstallation date ${day(a.installedDate)} is before the appointment date ${day(a.startDate)}. Installation normally follows appointment.`,
    })
  }

  // Ended but still flagged current
  if (a.isCurrent && a.endDate && a.endDate <= TODAY) {
    drafts.push({
      check: 'ended-but-current', reviewType: 'FIELD_DISCREPANCY', entityType: 'ASSIGNMENT', entityId: a.id, field: 'isCurrent',
      currentValue: 'true', suggestedValue: 'false', confidence: 'HIGH', batchId: `${SOURCE}:ended-but-current:${RUN_DATE}`,
      agentNotes: `${at}\n\nThe assignment ended on ${day(a.endDate)} but is still marked current.`,
    })
  }

  // Appointing pope vs. reign on the start date
  const reigning = getPopeForDate(a.startDate)
  if (a.appointingPope && reigning && a.appointingPope !== reigning) {
    drafts.push({
      check: 'appointing-pope', reviewType: 'FIELD_DISCREPANCY', entityType: 'ASSIGNMENT', entityId: a.id, field: 'appointingPope',
      currentValue: a.appointingPope, suggestedValue: reigning, confidence: 'HIGH', batchId: `${SOURCE}:appointing-pope:${RUN_DATE}`,
      agentNotes: `${at}\n\nappointingPope is "${a.appointingPope}", but ${reigning} was reigning on the start date ${day(a.startDate)}.`,
    })
  }

  // Appointment during a sede vacante
  if (a.startReason === 'appointed' && !reigning && day(a.startDate)! >= FIRST_COVERED_REIGN_START) {
    drafts.push({
      check: 'sede-vacante-start', reviewType: 'DATA_INTEGRITY', entityType: 'ASSIGNMENT', entityId: a.id, field: 'startDate',
      currentValue: day(a.startDate), confidence: 'MEDIUM',
      agentNotes: `${at}\n\nThe start date ${day(a.startDate)} falls in a sede vacante, when no appointments are made. Likely a wrong date — unless this is a coadjutor automatically succeeding, which can happen during a vacancy.`,
    })
  }

  // Role vs. see type. Current assignments only: seeType is the see's present
  // status, and many sees were raised to archdioceses after historical tenures.
  if (!a.isCurrent) return drafts
  // Filed for manual review rather than as a role fix: in practice a mismatch
  // more often means the assignment points at the wrong see.
  const archTier = ARCHBISHOP_TIER_SEE_TYPES.has(a.see.seeType as never)
  const plainTier = a.see.seeType === 'DIOCESE' || a.see.seeType === 'EPARCHY'
  const mismatch =
    (archTier && (a.role === 'diocesan_bishop' || a.role === 'bishop_emeritus')) ||
    (plainTier && (a.role === 'archbishop' || a.role === 'archbishop_emeritus'))
  if (mismatch) {
    drafts.push({
      check: 'role-see-type', reviewType: 'DATA_INTEGRITY', entityType: 'ASSIGNMENT', entityId: a.id, field: 'role',
      currentValue: a.role, confidence: 'MEDIUM',
      agentNotes: `${at}\n\nRole "${a.role}" doesn't match the see type ${a.see.seeType}. Check the see first — this pattern usually means the assignment is linked to the wrong see. Otherwise: the role may be wrong, the see may have been raised to an archdiocese after this person's tenure, or they may be a personal archbishop (ad personam).`,
    })
  }

  return drafts
}

function auditPerson(p: {
  id: string; name: string; dateOfBirth: Date | null; dateOfDeath: Date | null; assignments: AssignmentRow[]
}): Draft[] {
  const drafts: Draft[] = []
  const closed = new Set<string>()
  const open = (a: AssignmentRow) => (a.isCurrent || !a.endDate) && !closed.has(a.id)

  // 1. Retirement recorded (emeritus assignment) but the post retired from is still open
  for (const e of p.assignments) {
    const fromRoles = EMERITUS_PREDECESSOR_ROLES[e.role]
    if (!fromRoles) continue
    for (const a of p.assignments) {
      if (a.id === e.id || a.seeId !== e.seeId || !fromRoles.includes(a.role) || a.startDate > e.startDate || !open(a)) continue
      drafts.push(...closeAssignment(
        'superseded-by-emeritus', a, e.startDate, 'retired', 'HIGH',
        `${p.name}: ${describe(a)} is still open, but they have a later ${describe(e)}.`,
      ))
      closed.add(a.id)
    }
  }

  // 2. Unclosed transfer: same ordinary role current at two different sees
  const transferCandidates = p.assignments
    .filter(a => a.isCurrent && TRANSFER_ROLES.includes(a.role) && a.see.seeType !== 'TITULAR_SEE' && !closed.has(a.id))
    .sort((x, y) => x.startDate.getTime() - y.startDate.getTime())
  for (let i = 0; i < transferCandidates.length - 1; i++) {
    const earlier = transferCandidates[i]
    const later = transferCandidates[i + 1]
    if (earlier.seeId === later.seeId) continue
    drafts.push(...closeAssignment(
      'unclosed-transfer', earlier, later.startDate, 'transferred', 'HIGH',
      `${p.name}: ${describe(earlier)} is still current, but they were later appointed ${describe(later)}.`,
    ))
    closed.add(earlier.id)
  }

  // 3. Deceased with assignments still current
  if (p.dateOfDeath) {
    for (const a of p.assignments) {
      if (!a.isCurrent || closed.has(a.id)) continue
      drafts.push(...closeAssignment(
        'current-after-death', a, p.dateOfDeath, 'died', 'HIGH',
        `${p.name} died on ${day(p.dateOfDeath)}, but ${describe(a)} is still marked current.`,
      ))
      closed.add(a.id)
    }
    return drafts
  }

  const stillCurrent = p.assignments.filter(a => a.isCurrent && !closed.has(a.id))
  const activePosts = stillCurrent.filter(a =>
    !EMERITUS_ROLES.includes(a.role) && a.role !== 'apostolic_administrator' && a.see.seeType !== 'TITULAR_SEE' && a.see.scope !== 'REFERENCE')

  // 4. More than one active post that the checks above couldn't explain
  if (activePosts.length > 1) {
    drafts.push({
      check: 'multiple-current-posts', reviewType: 'DATA_INTEGRITY', entityType: 'PERSON', entityId: p.id, confidence: 'MEDIUM',
      agentNotes: `${p.name} holds ${activePosts.length} current posts:\n${activePosts.map(a => `• ${describe(a)}`).join('\n')}\n\nUsually one of these should have ended (e.g. a coadjutor who succeeded, or an auxiliary later made ordinary elsewhere). Close the stale one manually.`,
    })
  }

  // 5. Probably retired, but no retirement recorded
  if (p.dateOfBirth) {
    const age = ageOn(p.dateOfBirth, TODAY)
    const posts = activePosts.filter(a => EPISCOPAL_APPOINTMENT_ROLES.includes(a.role))
    if (age >= UNRECORDED_RETIREMENT_AGE && posts.length > 0) {
      drafts.push({
        check: 'possible-unrecorded-retirement', reviewType: 'DATA_INTEGRITY', entityType: 'PERSON', entityId: p.id, confidence: 'MEDIUM',
        agentNotes: `${p.name} is ${age} but still holds:\n${posts.map(a => `• ${describe(a)}`).join('\n')}\n\nBishops submit their resignation at 75, so this retirement is probably missing. Close the post and add an emeritus assignment if so.`,
      })
    }
  }

  return drafts
}

function auditSee(s: SeeRow): Draft[] {
  const drafts: Draft[] = []
  const label = seeLabel(s)

  if (s.isMetropolitan && (s.seeType === 'DIOCESE' || s.seeType === 'EPARCHY')) {
    drafts.push({
      check: 'metropolitan-see-type', reviewType: 'DATA_INTEGRITY', entityType: 'SEE', entityId: s.id, confidence: 'MEDIUM',
      agentNotes: `${label} is flagged metropolitan but typed ${s.seeType}. Either it should be an archdiocese/archeparchy, or the metropolitan flag is wrong.`,
    })
  }
  if (!s.isMetropolitan && ARCHBISHOP_TIER_SEE_TYPES.has(s.seeType as never)) {
    drafts.push({
      check: 'metropolitan-see-type', reviewType: 'DATA_INTEGRITY', entityType: 'SEE', entityId: s.id, confidence: 'LOW',
      agentNotes: `${label} is typed ${s.seeType} but not flagged metropolitan. Some archdioceses are not metropolitan sees, so this may be correct.`,
    })
  }

  if (!s.namePrefixOverride && PREFIXED_SEE_TYPES.includes(s.seeType) && GENERATED_PREFIX.test(s.name)) {
    const stripped = s.name.replace(GENERATED_PREFIX, '').trim()
    drafts.push({
      check: 'see-name-prefix', reviewType: 'FIELD_DISCREPANCY', entityType: 'SEE', entityId: s.id, field: 'name',
      currentValue: s.name, suggestedValue: stripped, confidence: 'HIGH',
      agentNotes: `The stored name "${s.name}" already includes a type prefix, so it displays as "${label}". The name should hold only the place name; the prefix is generated from the see type.`,
    })
  }

  return drafts
}

// ─── Main ─────────────────────────────────────────────────────────────────────

function dedupeKey(d: { reviewType: string; entityType: string; entityId: string | null; field?: string | null; suggestedValue?: string | null; sourceId?: string | null; check?: string }) {
  // Field fixes are identified by what they would change; manual findings by which check raised them.
  return d.reviewType === 'DATA_INTEGRITY'
    ? `${d.entityType}|${d.entityId}|${d.check ?? d.sourceId}`
    : `${d.entityType}|${d.entityId}|${d.field ?? ''}|${d.suggestedValue ?? ''}`
}

async function main() {
  const seeSelect = { id: true, name: true, seeType: true, namePrefixOverride: true, isMetropolitan: true, scope: true } as const
  const [people, sees, existing] = await Promise.all([
    prisma.person.findMany({
      select: {
        id: true, firstName: true, middleName: true, lastName: true, suffix: true, dateOfBirth: true, dateOfDeath: true,
        assignments: {
          select: {
            id: true, seeId: true, role: true, startDate: true, installedDate: true, endDate: true,
            startReason: true, endReason: true, appointingPope: true, isCurrent: true, see: { select: seeSelect },
          },
          orderBy: { startDate: 'asc' },
        },
      },
    }),
    prisma.see.findMany({ select: seeSelect }),
    prisma.dataReview.findMany({
      where: { source: SOURCE },
      select: { reviewType: true, entityType: true, entityId: true, field: true, suggestedValue: true, sourceId: true },
    }),
  ])

  const drafts: Draft[] = []
  for (const p of people) {
    const name = formatName(p, { honorific: false })
    for (const a of p.assignments) drafts.push(...auditAssignment(name, a))
    drafts.push(...auditPerson({ ...p, name }))
  }
  for (const s of sees) if (s.scope !== 'REFERENCE') drafts.push(...auditSee(s))

  const seen = new Set(existing.map(dedupeKey))
  const toCreate: Draft[] = []
  let skipped = 0
  for (const d of drafts) {
    const key = dedupeKey(d)
    if (seen.has(key)) { skipped++; continue }
    seen.add(key)
    toCreate.push(d)
  }

  const byCheck = new Map<string, Draft[]>()
  for (const d of toCreate) byCheck.set(d.check, [...(byCheck.get(d.check) ?? []), d])
  console.log(`Findings: ${drafts.length}, already filed: ${skipped}, new: ${toCreate.length}${dryRun ? ' (dry run)' : ''}`)
  for (const [check, list] of Array.from(byCheck.entries()).sort((a, b) => b[1].length - a[1].length)) {
    console.log(`\n${check}: ${list.length} review(s)`)
    for (const d of list.slice(0, 3)) console.log(`  [${d.confidence}] ${d.field ? `${d.field}: ${d.currentValue ?? '(empty)'} → ${d.suggestedValue ?? '(empty)'} | ` : ''}${d.agentNotes.split('\n')[0]}`)
  }

  if (dryRun || toCreate.length === 0) return
  const CHUNK = 200
  for (let i = 0; i < toCreate.length; i += CHUNK) {
    await prisma.dataReview.createMany({
      data: toCreate.slice(i, i + CHUNK).map(({ check, ...d }) => ({
        ...d,
        field: d.field ?? null,
        currentValue: d.currentValue ?? null,
        suggestedValue: d.suggestedValue ?? null,
        batchId: d.batchId ?? null,
        source: SOURCE,
        sourceId: check,
      })),
    })
  }
  console.log(`\nFiled ${toCreate.length} review(s).`)
}

main().finally(() => prisma.$disconnect())
