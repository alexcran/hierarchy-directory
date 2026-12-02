/**
 * Papal reigns, oldest first. Reigns are non-overlapping, and no episcopal
 * appointments are made during a sede vacante, so any appointment date maps to
 * at most one pope. `end` is the last day of the reign (inclusive); null means
 * the reign is ongoing.
 */
export const PAPAL_REIGNS = [
  { name: 'Pius X',       start: '1903-08-04', end: '1914-08-20' },
  { name: 'Benedict XV',  start: '1914-09-03', end: '1922-01-22' },
  { name: 'Pius XI',      start: '1922-02-06', end: '1939-02-10' },
  { name: 'Pius XII',     start: '1939-03-02', end: '1958-10-09' },
  { name: 'John XXIII',   start: '1958-10-28', end: '1963-06-03' },
  { name: 'Paul VI',      start: '1963-06-21', end: '1978-08-06' },
  { name: 'John Paul I',  start: '1978-08-26', end: '1978-09-28' },
  { name: 'John Paul II', start: '1978-10-16', end: '2005-04-02' },
  { name: 'Benedict XVI', start: '2005-04-19', end: '2013-02-28' },
  { name: 'Francis',      start: '2013-03-13', end: '2025-04-21' },
  { name: 'Leo XIV',      start: '2025-05-08', end: null },
] as const

export type PopeName = (typeof PAPAL_REIGNS)[number]['name']

export const POPE_NAMES: readonly PopeName[] = PAPAL_REIGNS.map(r => r.name)

export function isPopeName(value: string): value is PopeName {
  return (POPE_NAMES as readonly string[]).includes(value)
}

// Dates are stored as UTC midnight (Prisma @db.Date), so compare on the
// UTC calendar day to avoid timezone drift at reign boundaries.
function toDayString(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/** Returns the pope reigning on the given date, or null (sede vacante or before 1903). */
export function getPopeForDate(date: Date): PopeName | null {
  const day = toDayString(date)
  for (const reign of PAPAL_REIGNS) {
    if (day >= reign.start && (reign.end === null || day <= reign.end)) return reign.name
  }
  return null
}

// Start reasons that are a papal act. Excludes 'retired' (emeritus) and
// 'succeeded' (a coadjutor succeeds automatically; his pope is the one who named him coadjutor).
const PAPAL_START_REASONS = ['appointed', 'transferred', 'elected']

/**
 * The pope who made this appointment: the value set by hand on the assignment,
 * otherwise the pope reigning on its start date. Null for assignments that
 * aren't papal appointments (emeritus status, coadjutor succession).
 */
export function effectiveAppointingPope(a: {
  appointingPope: string | null
  startDate: Date | string
  startReason: string
  role: string
}): { pope: string; derived: boolean } | null {
  if (a.appointingPope) return { pope: a.appointingPope, derived: false }
  if (a.role.endsWith('_emeritus') || !PAPAL_START_REASONS.includes(a.startReason)) return null
  const start = typeof a.startDate === 'string' ? new Date(`${a.startDate.slice(0, 10)}T00:00:00Z`) : a.startDate
  if (Number.isNaN(start.getTime())) return null
  const pope = getPopeForDate(start)
  return pope ? { pope, derived: true } : null
}

/**
 * The pope who first appointed someone to the episcopate, given their earliest
 * episcopal assignment: its appointing pope (hand-set value wins), falling back
 * to the reign on its start date.
 */
export function elevatedByPopeFor(
  first: { appointingPope: string | null; startDate: Date; startReason: string; role: string } | undefined | null,
): string | null {
  if (!first) return null
  return effectiveAppointingPope(first)?.pope ?? getPopeForDate(first.startDate)
}

/** Returns the inclusive reign dates (UTC midnight) for a pope, or null if unknown. */
export function getDateRangeForPope(popeName: string): { start: Date; end: Date | null } | null {
  const reign = PAPAL_REIGNS.find(r => r.name === popeName)
  if (!reign) return null
  return {
    start: new Date(`${reign.start}T00:00:00Z`),
    end: reign.end ? new Date(`${reign.end}T00:00:00Z`) : null,
  }
}
