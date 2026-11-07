import type { Route, View } from './navigation'

/**
 * The phone tab bar's tabs, then the pages of its "More" menu: together every view of the sidebar.
 *
 * @requirement REQ-UI-012
 * @see docs/srs/07-ui.md
 */
export const TAB_VIEWS = ['Songs', 'Albums', 'Artists', 'Playlists'] as const satisfies readonly View[]
export const MORE_VIEWS = ['Favorites', 'Sources', 'Settings'] as const satisfies readonly View[]
export const MORE_TAB = 'More'

export type Tab = (typeof TAB_VIEWS)[number] | typeof MORE_TAB

/** The tab marked current for a route: its view's tab (album pages under Albums...), or "More". */
export function currentTab(route: Route | null): Tab | null {
  if (!route) return null
  return (TAB_VIEWS as readonly View[]).includes(route.view) ? (route.view as Tab) : MORE_TAB
}
