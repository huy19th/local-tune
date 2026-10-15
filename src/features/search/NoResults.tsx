import { clearSearch } from './store'

/**
 * Shown instead of a view's list when the search matches nothing.
 *
 * @requirement REQ-LIB-007
 * @see docs/srs/02-library.md
 */
export function NoResults({ query }: { query: string }) {
  return (
    <div className="empty-view no-results">
      <p className="muted">No results for “{query.trim()}”</p>
      <button type="button" onClick={clearSearch}>
        Clear search
      </button>
    </div>
  )
}
