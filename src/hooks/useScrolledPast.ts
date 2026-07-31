'use client'
import { useState } from 'react'

/**
 * Tracks whether a scrollable element has scrolled away from the top — used
 * to toggle a header's bottom border on only once content has scrolled
 * beneath it. Attach `onScroll` directly to the scrolling element.
 */
export function useScrolledPast() {
  const [scrolled, setScrolled] = useState(false)

  function onScroll(e: React.UIEvent<HTMLDivElement>) {
    setScrolled(e.currentTarget.scrollTop > 0)
  }

  return { scrolled, onScroll }
}
