import prisma from '@/lib/prisma'
import { EPISCOPAL_APPOINTMENT_ROLES } from '@/lib/utils/roles'
import { getPopeForDate } from '@/lib/utils/papalReigns'

/**
 * Recomputes Person.elevatedByPope from the person's earliest episcopal
 * appointment. Call after any create/update/delete of that person's assignments.
 */
export async function recomputeElevatedByPope(personId: string): Promise<void> {
  const first = await prisma.assignment.findFirst({
    where: { personId, role: { in: EPISCOPAL_APPOINTMENT_ROLES } },
    orderBy: { startDate: 'asc' },
    select: { startDate: true },
  })
  await prisma.person.update({
    where: { id: personId },
    data: { elevatedByPope: first ? getPopeForDate(first.startDate) : null },
  })
}
