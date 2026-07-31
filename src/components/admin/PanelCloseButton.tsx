'use client'
import { ArrowLeft, X } from 'lucide-react'

/** Back-arrow below `lg` (mobile: panel replaces the view), X at `lg`+ (desktop: overlay). */
export function PanelCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button onClick={onClose} className="text-text-tertiary hover:text-text-primary flex-shrink-0" aria-label="Close">
      <ArrowLeft className="w-5 h-5 lg:hidden" />
      <X className="w-5 h-5 hidden lg:block" />
    </button>
  )
}
