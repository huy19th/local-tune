import { useRef } from 'react'
import { navigationStore, type Route, type View } from '../../app/navigation'
import { CloseIcon, SearchIcon } from '../../ui/icons'
import { clearSearch, setSearchText, useSearch } from './store'

const PLACEHOLDERS: Record<View, string> = {
  Songs: 'Search songs',
  Albums: 'Search albums',
  Artists: 'Search artists',
  Favorites: 'Search favorites',
  Playlists: 'Search playlists',
  Sources: 'Search',
}

/**
 * The search bar at the top of the main area. It filters the current view; on an album, artist or playlist
 * page, typing goes back to that page's view, filtered.
 *
 * @requirement REQ-LIB-007
 * @see docs/srs/02-library.md
 */
export function SearchBar({ route }: { route: Route }) {
  const text = useSearch((s) => s.text)
  const inputRef = useRef<HTMLInputElement>(null)
  const onDetailPage = 'albumKey' in route || 'artistKey' in route || 'playlistId' in route

  return (
    <div className="search-bar" role="search">
      <div className="search-field">
        <SearchIcon size={18} />
        <input
          ref={inputRef}
          type="search"
          aria-label="Search"
          placeholder={PLACEHOLDERS[route.view]}
          value={text}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => {
            const value = e.target.value
            if (onDetailPage && value.trim()) {
              setSearchText(value, true)
              navigationStore.getState().show(route.view)
            } else {
              setSearchText(value)
            }
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return
            e.preventDefault()
            if (text) clearSearch()
            else e.currentTarget.blur()
          }}
        />
        {text && (
          <button
            type="button"
            className="icon-button search-clear"
            aria-label="Clear search"
            onClick={() => {
              clearSearch()
              inputRef.current?.focus()
            }}
          >
            <CloseIcon size={16} />
          </button>
        )}
      </div>
    </div>
  )
}
