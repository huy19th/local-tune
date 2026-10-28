import type { View } from '../../app/navigation'
import { ViewHeading } from '../../app/ViewHeading'
import { sourcesStore } from '../sources/store'

/** Empty state for library views when no music folder has been added yet. */
export function AddFolderPrompt({ headingId, view, what }: { headingId: string; view: View; what: string }) {
  return (
    <section className="empty-view" aria-labelledby={headingId}>
      <ViewHeading view={view} id={headingId} />
      <p className="muted">Add a music folder to see your {what} here.</p>
      <button type="button" className="primary" onClick={() => void sourcesStore.getState().addFolder()}>
        Add folder
      </button>
    </section>
  )
}
