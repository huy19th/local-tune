import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

/** A modal `<dialog>`, open while mounted. Escape or the backdrop's "Cancel" call `onClose`. */
export function Dialog({
  title,
  className,
  onClose,
  children,
}: {
  title: string
  /** Added to the dialog's own class, e.g. for a wider dialog. */
  className?: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    // jsdom has no showModal().
    if (dialog && !dialog.open) dialog.showModal?.()
    return () => dialog?.close?.()
  }, [])

  return (
    <dialog
      ref={ref}
      className={className ? `dialog ${className}` : 'dialog'}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  )
}

/**
 * Asks for a name (new or renamed playlist). `onSubmit` returns a problem to show, or null when done.
 */
export function NameDialog({
  title,
  submitLabel,
  initialName = '',
  onSubmit,
  onClose,
}: {
  title: string
  submitLabel: string
  initialName?: string
  onSubmit: (name: string) => Promise<string | null>
  onClose: () => void
}) {
  const [name, setName] = useState(initialName)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inputId = useId()

  return (
    <Dialog title={title} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          const error = await onSubmit(name)
          setBusy(false)
          if (error) setProblem(error)
          else onClose()
        }}
      >
        <label htmlFor={inputId}>Name</label>
        <input
          id={inputId}
          value={name}
          autoFocus
          maxLength={200}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${inputId}-problem` : undefined}
          onChange={(e) => {
            setName(e.currentTarget.value)
            setProblem(null)
          }}
        />
        {problem && (
          <p id={`${inputId}-problem`} className="field-problem" role="alert">
            {problem}
          </p>
        )}
        <div className="dialog-buttons">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {submitLabel}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string
  message: ReactNode
  confirmLabel: string
  onConfirm: () => void | Promise<void>
  onClose: () => void
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{message}</p>
      <div className="dialog-buttons">
        <button type="button" onClick={onClose} autoFocus>
          Cancel
        </button>
        <button
          type="button"
          className="primary danger"
          onClick={async () => {
            await onConfirm()
            onClose()
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}
