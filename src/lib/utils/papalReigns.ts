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

/** Returns the inclusive reign dates (UTC midnight) for a pope, or null if unknown. */
export function getDateRangeForPope(popeName: string): { start: Date; end: Date | null } | null {
  const reign = PAPAL_REIGNS.find(r => r.name === popeName)
  if (!reign) return null
  return {
    start: new Date(`${reign.start}T00:00:00Z`),
    end: reign.end ? new Date(`${reign.end}T00:00:00Z`) : null,
  }
}
