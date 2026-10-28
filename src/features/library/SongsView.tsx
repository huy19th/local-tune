import { songFields } from '../search/match'
import { NoResults } from '../search/NoResults'
import { useSearch, useSearchResults } from '../search/store'
import { useSources } from '../sources/store'
import { SongTable } from '../song-list/SongTable'
import { useLibrary } from './store'
import { AddFolderPrompt } from './AddFolderPrompt'

/**
 * Every song in the library, filtered by the search bar.
 *
 * @requirement REQ-LIB-004
 * @requirement REQ-LIB-007
 * @see docs/srs/02-library.md
 */
export function SongsView() {
  const allSongs = useLibrary((s) => s.songs)
  const songs = useSearchResults(allSongs, songFields)
  const query = useSearch((s) => s.query)
  const hasSources = useSources((s) => s.sources.length > 0)
  const scanning = useLibrary((s) => Object.values(s.bySource).some((l) => l.scanning))

  if (!hasSources) return <AddFolderPrompt headingId="songs-heading" view="Songs" what="songs" />

  return (
    <SongTable
      songs={songs}
      view="Songs"
      headingId="songs-heading"
      listLabel="Songs"
      filter={query}
      status={scanning ? ' · scanning…' : undefined}
      empty={
        allSongs.length > 0 ? (
          <NoResults query={query} />
        ) : (
          <p className="muted">{scanning ? 'Scanning your music…' : 'No songs found in your music folders.'}</p>
        )
      }
    />
  )
}
