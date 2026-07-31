import { requireAdmin } from '@/lib/auth'
import prisma from '@/lib/prisma'
import { AdminNav } from '@/components/admin/AdminNav'
import { ToastProvider } from '@/components/ui/Toast'

export const dynamic = 'force-dynamic'

export default async function AdminProtectedLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin()

  const reviewsPendingCount = await prisma.dataReview.count({ where: { status: 'PENDING' } })

  return (
    <ToastProvider>
      <div className="max-w-5xl mx-auto px-6 py-8 w-full">
        <AdminNav reviewsPendingCount={reviewsPendingCount} />
        <div className="mt-8">{children}</div>
      </div>
    </ToastProvider>
  )
}
