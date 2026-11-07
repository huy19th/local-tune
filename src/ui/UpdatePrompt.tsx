import { dismissUpdate, reloadToUpdate, useUpdateReady } from '../platform/serviceWorker'

/**
 * Says that a new version of the app is ready and offers "Reload". It doesn't block anything and stays until
 * the user acts on it: the app never reloads by itself.
 *
 * @requirement REQ-UI-011
 * @see docs/srs/07-ui.md
 */
export function UpdatePrompt() {
  const ready = useUpdateReady()
  return (
    <div className="update-region" aria-live="polite">
      {ready && (
        <div className="update-prompt" role="group" aria-label="New version">
          <span>A new version of Local Tune is available.</span>
          <button type="button" className="primary" onClick={reloadToUpdate}>
            Reload
          </button>
          <button type="button" className="update-dismiss" aria-label="Later" onClick={dismissUpdate}>
            ×
          </button>
        </div>
      )}
    </div>
  )
}
