'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SignOutButton } from '@/components/admin/SignOutButton'

const TABS = [
  { href: '/admin',          label: 'Dashboard', exact: true },
  { href: '/admin/bishops',  label: 'Bishops' },
  { href: '/admin/dioceses', label: 'Dioceses' },
  { href: '/admin/reviews',  label: 'Reviews' },
  { href: '/admin/import',   label: 'Import' },
  { href: '/admin/settings', label: 'Settings' },
]

export function AdminNav({ reviewsPendingCount = 0 }: { reviewsPendingCount?: number }) {
  const pathname = usePathname()
  return (
    <div className="border-b border-border flex items-end justify-between">
      <nav className="flex items-end gap-0 -mb-px">
        {TABS.map(({ href, label, exact }) => {
          const active = exact ? pathname === href : pathname.startsWith(href)
          return (
            <Link
              key={href}
              href={href}
              className={`px-4 py-2.5 text-sm font-body border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                active
                  ? 'border-burgundy text-burgundy font-semibold'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              {label}
              {href === '/admin/reviews' && reviewsPendingCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 text-[11px] font-body font-semibold text-white bg-burgundy rounded-full">
                  {reviewsPendingCount}
                </span>
              )}
            </Link>
          )
        })}
      </nav>
      <div className="pb-2.5">
        <SignOutButton />
      </div>
    </div>
  )
}
