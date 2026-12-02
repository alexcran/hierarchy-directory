export const ELECT_ROLES = ['bishop_elect', 'archbishop_elect', 'auxiliary_bishop_elect']
export const ORDINARY_ROLES = ['ordinary', 'diocesan_bishop', 'archbishop', 'bishop_elect', 'archbishop_elect']
export const AUXILIARY_ROLES = ['auxiliary', 'auxiliary_bishop_elect']
export const EMERITUS_ROLES = ['archbishop_emeritus', 'bishop_emeritus', 'auxiliary_emeritus', 'coadjutor_emeritus']
// Roles whose appointment makes someone a bishop. Excludes emeritus roles
// (their startDate is a retirement date) and apostolic_administrator (often a
// priest, or a bishop already elevated elsewhere).
export const EPISCOPAL_APPOINTMENT_ROLES = [
  'diocesan_bishop', 'archbishop', 'ordinary', 'bishop', 'auxiliary', 'coadjutor', ...ELECT_ROLES,
]

/** The emeritus role someone holds after retiring from `role`, or null if none applies. */
export function toEmeritusRole(role: string): string | null {
  if (role === 'auxiliary') return 'auxiliary_emeritus'
  if (role === 'coadjutor') return 'coadjutor_emeritus'
  if (role === 'archbishop') return 'archbishop_emeritus'
  if (role === 'ordinary' || role === 'diocesan_bishop' || role === 'bishop') return 'bishop_emeritus'
  return null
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
