'use client'
import { useEffect, useState } from 'react'

interface CrmListPanelLayoutProps {
  list: React.ReactNode
  /** Detail panel content, or null when nothing is selected. */
  panel: React.ReactNode | null
  onClose: () => void
}

/**
 * List-on-the-left, slide-in-panel-on-the-right shell shared by the CRM-style
 * admin boards (Bishops, Reviews). The panel is a fixed overlay over the full-
 * width list, not a layout column — the list never resizes.
 *
 * The sliding element is always mounted so the transform transition can
 * actually animate: opening sets content then flips `open` on the next frame;
 * switching to different content while already open swaps it immediately with
 * no re-animation; closing flips `open` and only clears the content once the
 * slide-out transition finishes (`onTransitionEnd`), so it doesn't blank first.
 */
export function CrmListPanelLayout({ list, panel, onClose }: CrmListPanelLayoutProps) {
  const [renderedContent, setRenderedContent] = useState<React.ReactNode | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (panel) {
      setRenderedContent(panel)
      const raf = requestAnimationFrame(() => setOpen(true))
      return () => cancelAnimationFrame(raf)
    }
    setOpen(false)
  }, [panel])

  useEffect(() => {
    document.body.style.overflow = panel ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [panel])

  useEffect(() => {
    if (!panel) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [panel, onClose])

  return (
    <>
      {list}

      {/* Backdrop — desktop only; on mobile the panel replaces the view instead */}
      {open && (
        <div
          className="hidden lg:block fixed top-24 md:top-16 right-0 bottom-0 left-0 z-30 bg-black/20"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/*
        This shell is a fixed-size, non-scrolling box — the detail panel
        rendered inside it (BishopDetailPanel/ReviewDetailPanel) owns its own
        header/scrollable-body/footer layout via plain flexbox, deliberately
        avoiding `position: sticky` (which proved unreliable here once this
        element's slide-in `transform` was in the ancestor chain).
      */}
      <div
        className={`fixed top-24 md:top-16 right-0 h-[calc(100vh-6rem)] md:h-[calc(100vh-4rem)] w-full lg:w-[580px] z-40 bg-white shadow-[-4px_0_12px_rgba(0,0,0,0.08)] overflow-hidden transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        onTransitionEnd={() => { if (!open) setRenderedContent(null) }}
      >
        {renderedContent}
      </div>
    </>
  )
}
