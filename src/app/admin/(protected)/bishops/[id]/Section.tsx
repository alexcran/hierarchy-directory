'use client'
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'

interface Props {
  id: string
  title: string
  defaultOpen?: boolean
  children: React.ReactNode
}

// A slim collapsible label + anchor, not a bordered box — the editors it wraps
// already render their own card chrome, so this only adds the jump-nav anchor
// and open/closed toggle on top, per the full-record page's "escape hatch" spec.
export function Section({ id, title, defaultOpen = true, children }: Props) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <div id={id} className="scroll-mt-32">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 py-2 text-left group"
      >
        <ChevronDown className={`w-4 h-4 text-text-tertiary transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        <h2 className="font-body text-xs font-semibold text-text-secondary uppercase tracking-wide group-hover:text-text-primary transition-colors">
          {title}
        </h2>
      </button>
      {open && <div className="mt-2 space-y-6">{children}</div>}
    </div>
  )
}
