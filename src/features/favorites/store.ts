import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { db, type LocalTuneDb } from '../../db/schema'

export interface FavoritesState {
  /** Favorite song IDs → when they were favorited. Keyed by song identity, so tag edits keep them (REQ-LIB-001). */
  addedAt: ReadonlyMap<string, number>
  /** Reads the stored favorites. */
  load(): Promise<void>
  /** Favorites or unfavorites a song. */
  toggle(songId: string): Promise<void>
  /** Unfavorites a song, e.g. one that is no longer in the library. */
  remove(songId: string): Promise<void>
}

export interface FavoritesDeps {
  db: LocalTuneDb
  now: () => number
}

/**
 * @requirement REQ-FAV-001
 * @see docs/srs/04-favorites.md
 */
export function createFavoritesStore(deps: FavoritesDeps) {
  return createStore<FavoritesState>()((set, get) => {
    const change = (songId: string, addedAt: number | null) => {
      const next = new Map(get().addedAt)
      if (addedAt === null) next.delete(songId)
      else next.set(songId, addedAt)
      set({ addedAt: next })
    }

    return {
      addedAt: new Map(),

      async load() {
        const records = await deps.db.favorites.toArray()
        set({ addedAt: new Map(records.map((r) => [r.songId, r.addedAt])) })
      },

      // The state changes first, so the heart responds at once everywhere; the write follows.
      async toggle(songId) {
        if (get().addedAt.has(songId)) return get().remove(songId)
        const addedAt = deps.now()
        change(songId, addedAt)
        await deps.db.favorites.put({ songId, addedAt })
      },

      async remove(songId) {
        change(songId, null)
        await deps.db.favorites.delete(songId)
      },
    }
  })
}

export const favoritesStore = createFavoritesStore({ db, now: () => Date.now() })

export function useFavorites<T>(selector: (state: FavoritesState) => T): T {
  return useStore(favoritesStore, selector)
}

export const useIsFavorite = (songId: string | undefined): boolean =>
  useFavorites((s) => songId !== undefined && s.addedAt.has(songId))
