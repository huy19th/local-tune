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
  /** Pages to go back to, most recent last. Cleared when a top-level view is picked. */
  history: Route[]
  /** Shows a top-level view, or a page picked from the nav, starting a new history. */
  show(target: View | Route): void
  /** Opens an album, artist or playlist page, remembering the current page for "Back". */
  open(route: Route): void
  back(): void
}

export const navigationStore = createStore<NavigationState>()((set, get) => ({
  route: null,
  history: [],
  show: (target) => set({ route: typeof target === 'string' ? { view: target } : target, history: [] }),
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
