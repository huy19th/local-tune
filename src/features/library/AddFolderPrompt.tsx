import type { View } from '../../app/navigation'
import { ViewHeading } from '../../app/ViewHeading'
import { sourcesStore } from '../sources/store'

/**
 * Empty state for library views when no music folder has been chosen yet.
 *
 * @requirement REQ-SRC-007
 * @see docs/srs/01-source.md
 */
export function AddFolderPrompt({ headingId, view, what }: { headingId: string; view: View; what: string }) {
  return (
    <section className="empty-view" aria-labelledby={headingId}>
      <ViewHeading view={view} id={headingId} />
      <p className="muted">Choose your music folder to see your {what} here.</p>
      <button type="button" className="primary" onClick={() => void sourcesStore.getState().chooseFolder()}>
        Choose music folder
      </button>
    </section>
  )
}
