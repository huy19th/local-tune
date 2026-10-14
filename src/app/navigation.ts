import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

export const VIEWS = ['Songs', 'Albums', 'Artists', 'Favorites', 'Playlists', 'Sources'] as const
export type View = (typeof VIEWS)[number]

/** A top-level view, or an album / artist / playlist page (shown under its view in the nav). */
export type Route =
  | { view: View }
  | { view: 'Albums'; albumKey: string }
  | { view: 'Artists'; artistKey: string }
  | { view: 'Playlists'; playlistId: string }

interface NavigationState {
  /** Null until the start view is chosen. */
  route: Route | null
  /**
   * Shows a top-level view or an album / artist / playlist page. There is no "Back": the navigation's view
   * buttons return to the lists.
   */
  show(target: View | Route): void
}

export const navigationStore = createStore<NavigationState>()((set) => ({
  route: null,
  show: (target) => set({ route: typeof target === 'string' ? { view: target } : target }),
}))

export function useNavigation<T>(selector: (state: NavigationState) => T): T {
  return useStore(navigationStore, selector)
}
