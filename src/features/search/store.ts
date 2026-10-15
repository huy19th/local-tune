import { useMemo } from 'react'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { filterBySearch } from './match'

/** How long after the last keystroke the views filter. */
export const SEARCH_DELAY_MS = 150

interface SearchState {
  /** What is in the search field. */
  text: string
  /** What the views filter by: `text`, once the user pauses typing. */
  query: string
}

/**
 * The top search bar's text. Kept in memory only: it survives switching views, not a reload.
 *
 * @requirement REQ-LIB-007
 * @see docs/srs/02-library.md
 */
export const searchStore = createStore<SearchState>()(() => ({ text: '', query: '' }))

let timer: ReturnType<typeof setTimeout> | undefined

/** Sets the search text; the views follow after a short pause, or at once when `immediate` or emptied. */
export function setSearchText(text: string, immediate = false) {
  clearTimeout(timer)
  if (immediate || !text.trim()) {
    searchStore.setState({ text, query: text })
  } else {
    searchStore.setState({ text })
    timer = setTimeout(() => searchStore.setState({ query: text }), SEARCH_DELAY_MS)
  }
}

export function clearSearch() {
  setSearchText('')
}

export function useSearch<T>(selector: (state: SearchState) => T): T {
  return useStore(searchStore, selector)
}

/** `items` filtered by the current search. `fieldsOf` must be stable (a module-level function). */
export function useSearchResults<T>(items: readonly T[], fieldsOf: (item: T) => readonly (string | undefined)[]) {
  const query = useSearch((s) => s.query)
  return useMemo(() => filterBySearch(items, query, fieldsOf), [items, query, fieldsOf])
}
