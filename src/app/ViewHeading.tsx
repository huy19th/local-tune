import type { View } from './navigation'
import { VIEW_ICONS } from './viewIcons'

/**
 * A top-level view's page title, with the view's sidebar icon on its left.
 *
 * @requirement REQ-UI-002
 * @see docs/srs/07-ui.md
 */
export function ViewHeading({ view, id }: { view: View; id: string }) {
  const Icon = VIEW_ICONS[view]
  return (
    <h1 id={id} className="view-heading">
      <Icon size={30} />
      {view}
    </h1>
  )
}
