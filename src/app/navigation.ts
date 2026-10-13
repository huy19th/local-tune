import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

export const VIEWS = ['Songs', 'Albums', 'Artists', 'Favorites', 'Playlists', 'Sources'] as const
export type View = (typeof VIEWS)[number]

/** A top-level view, or an album / artist page (shown under Albums / Artists in the nav). */
export type Route = { view: View } | { view: 'Albums'; albumKey: string } | { view: 'Artists'; artistKey: string }

interface NavigationState {
  /** Null until the start view is chosen. */
  route: Route | null
  /** Pages to go back to, most recent last. Cleared when a top-level view is picked. */
  history: Route[]
  /** Shows a top-level view. */
  show(view: View): void
  /** Opens an album or artist page, remembering the current page for "Back". */
  open(route: Route): void
  back(): void
}

export const navigationStore = createStore<NavigationState>()((set, get) => ({
  route: null,
  history: [],
  show: (view) => set({ route: { view }, history: [] }),
  open(route) {
    const current = get().route
    set({ route, history: current ? [...get().history, current] : [] })
  },
  back() {
    const history = get().history
    if (history.length) set({ route: history.at(-1)!, history: history.slice(0, -1) })
  },
}))

export function useNavigation<T>(selector: (state: NavigationState) => T): T {
  return useStore(navigationStore, selector)
}
