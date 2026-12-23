import type { View } from './navigation'

/**
 * A top-level view's page title, with the number of items the page lists right after it, in brackets, when given.
 * The count sits beside the `h1`, not in it, so the heading is named by the view alone.
 *
 * @requirement REQ-UI-029
 * @see docs/srs/07-ui.md
 */
export function ViewHeading({ view, id, count }: { view: View; id: string; count?: number }) {
  const heading = (
    <h1 id={id} className="view-heading">
      {view}
    </h1>
  )
  if (count === undefined) return heading
  return (
    <div className="view-title">
      {heading}
      <span className="view-count muted">({count.toLocaleString()})</span>
    </div>
  )
}
