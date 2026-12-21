import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

export const VIEWS = ['Songs', 'Albums', 'Artists', 'Favorites', 'Playlists', 'Sources'] as const
/** Shown in the sidebar below `VIEWS`, set apart from them (REQ-UI-004). */
export const SETTINGS_VIEW = 'Settings'
export type View = (typeof VIEWS)[number] | typeof SETTINGS_VIEW

/** A top-level view, or an album / artist / playlist page (shown under its view in the nav). */
export type Route =
  | { view: View }
  | { view: 'Albums'; albumKey: string }
  | { view: 'Artists'; artistKey: string }
  | { view: 'Playlists'; playlistId: string }

interface NavigationState {
  /** Null until the start view is chosen. */
  route: Route | null
  /** Pages to go back to, most recent last. */
  history: Route[]
  /** Pages left with "Back", to go forward to, the next one last. Cleared when a new page is opened. */
  forward: Route[]
  /** Shows a top-level view, or a page picked from the nav. */
  show(target: View | Route): void
  /** Opens an album, artist or playlist page. */
  open(route: Route): void
  back(): void
  next(): void
}

const sameRoute = (a: Route, b: Route) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The page shown and the pages to go back and forward to, as in a web browser: every page change (a view from the
 * nav, an album, artist or playlist page) is remembered, and opening a page clears the pages ahead. In memory only.
 *
 * @requirement REQ-UI-021
 * @see docs/srs/07-ui.md
 */
export const navigationStore = createStore<NavigationState>()((set, get) => {
  const go = (route: Route) => {
    const { route: current, history } = get()
    if (current && sameRoute(current, route)) return
    set({ route, history: current ? [...history, current] : history, forward: [] })
  }
  return {
    route: null,
    history: [],
    forward: [],
    show: (target) => go(typeof target === 'string' ? { view: target } : target),
    open: go,
    back() {
      const { route, history, forward } = get()
      if (!history.length) return
      set({ route: history.at(-1)!, history: history.slice(0, -1), forward: route ? [...forward, route] : forward })
    },
    next() {
      const { route, history, forward } = get()
      if (!forward.length) return
      set({ route: forward.at(-1)!, forward: forward.slice(0, -1), history: route ? [...history, route] : history })
    },
  }
})

/** `Alt+←` / `Alt+→` go back / next, as in a browser; listed in the keyboard shortcuts (REQ-UI-017, REQ-UI-021). */
export const NAVIGATION_SHORTCUTS = [
  { keys: ['Alt', 'ArrowLeft'], label: 'Go back', run: () => navigationStore.getState().back() },
  { keys: ['Alt', 'ArrowRight'], label: 'Go forward', run: () => navigationStore.getState().next() },
] as const

export function useNavigation<T>(selector: (state: NavigationState) => T): T {
  return useStore(navigationStore, selector)
}
