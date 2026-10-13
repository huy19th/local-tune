import { toastStore, useToast } from './toastStore'

/** Short-lived message above the player bar. The live region stays mounted so screen readers announce changes. */
export function Toast() {
  const text = useToast((s) => s.text)
  const id = useToast((s) => s.id)
  return (
    <div className="toast-region" aria-live="polite">
      {text && (
        <div className="toast" key={id}>
          <span>{text}</span>
          <button type="button" aria-label="Dismiss" onClick={() => toastStore.setState({ text: null })}>
            ×
          </button>
        </div>
      )}
    </div>
  )
}
