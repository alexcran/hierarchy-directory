'use client'

interface ConfirmDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  busy?: boolean
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
}

// Generalized from the "create emeritus assignment?" modal in AssignmentsEditor.tsx —
// the only modal precedent in this codebase.
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl border border-border shadow-xl w-[480px] max-w-[90vw] p-6 space-y-4">
        <h3 className="font-body text-sm font-semibold text-text-primary">{title}</h3>
        <p className="text-sm font-body text-text-secondary">{message}</p>

        {error && <p className="text-sm font-body text-red-600">{error}</p>}

        <div className="flex gap-3 pt-1">
          <button
            onClick={onConfirm}
            disabled={busy}
            className="px-4 py-2 bg-burgundy text-white text-sm font-body font-semibold rounded-lg hover:bg-burgundy/90 disabled:opacity-50"
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
          <button
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 text-sm font-body text-text-secondary hover:text-text-primary"
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
