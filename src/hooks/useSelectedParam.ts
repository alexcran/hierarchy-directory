'use client'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useCallback } from 'react'

/** URL-driven "which item is open" state, e.g. `?selected=<id>`, modeled on useFilters.ts's conventions. */
export function useSelectedParam(paramName = 'selected') {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const selected = searchParams.get(paramName)

  const setSelected = useCallback((id: string | null) => {
    const params = new URLSearchParams(searchParams.toString())
    if (id) params.set(paramName, id)
    else params.delete(paramName)
    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }, [router, pathname, searchParams, paramName])

  return { selected, setSelected }
}
