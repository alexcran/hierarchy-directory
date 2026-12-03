export const ELECT_ROLES = ['bishop_elect', 'archbishop_elect', 'auxiliary_bishop_elect']
export const ORDINARY_ROLES = ['ordinary', 'diocesan_bishop', 'archbishop', 'bishop_elect', 'archbishop_elect']
export const AUXILIARY_ROLES = ['auxiliary', 'auxiliary_bishop_elect']
export const EMERITUS_ROLES = ['archbishop_emeritus', 'bishop_emeritus', 'auxiliary_emeritus', 'coadjutor_emeritus']
// Roles whose appointment makes someone a bishop. Excludes emeritus roles
// (their startDate is a retirement date) and apostolic_administrator (often a
// priest, or a bishop already elevated elsewhere).
export const EPISCOPAL_APPOINTMENT_ROLES = [
  'diocesan_bishop', 'archbishop', 'ordinary', 'bishop', 'auxiliary', 'coadjutor', 'apostolic_nuncio', ...ELECT_ROLES,
]

/**
 * Assignments that made (or presuppose) someone a bishop: an episcopal role, or
 * any post that came with a titular see (curial officials, nuncios).
 */
export const EPISCOPAL_APPOINTMENT_WHERE = {
  OR: [{ role: { in: EPISCOPAL_APPOINTMENT_ROLES } }, { titularSee: { not: null } }],
}

/** The emeritus role someone holds after retiring from `role`, or null if none applies. */
export function toEmeritusRole(role: string): string | null {
  if (role === 'auxiliary') return 'auxiliary_emeritus'
  if (role === 'coadjutor') return 'coadjutor_emeritus'
  if (role === 'archbishop') return 'archbishop_emeritus'
  if (role === 'ordinary' || role === 'diocesan_bishop' || role === 'bishop') return 'bishop_emeritus'
  return null
}

/**
 * The assignment to headline as someone's current post: current, not an apostolic
 * administration, preferring covered (US) sees over reference posts held alongside
 * them (e.g. Archbishop of Newark over Superior of Turks and Caicos).
 */
export function pickCurrentAssignment<T extends { isCurrent: boolean; role: string; see: { scope?: string } }>(assignments: T[]): T | null {
  const current = assignments.filter(a => a.isCurrent)
  const posts = current.filter(a => a.role !== 'apostolic_administrator')
  return posts.find(a => a.see.scope !== 'REFERENCE') ?? posts[0] ?? null
}

export function isElectRole(role: string | null | undefined): boolean {
  return !!role && ELECT_ROLES.includes(role)
}

export function convertElectRole(role: string): string {
  switch (role) {
    case 'bishop_elect': return 'diocesan_bishop'
    case 'archbishop_elect': return 'archbishop'
    case 'auxiliary_bishop_elect': return 'auxiliary'
    default: return role
  }
}
