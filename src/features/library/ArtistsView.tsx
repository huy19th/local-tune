import { navigationStore } from '../../app/navigation'
import { ViewHeading } from '../../app/ViewHeading'
import { Card, CardGrid } from '../../ui/CardGrid'
import { Cover } from '../../ui/Cover'
import { countsOf } from '../../ui/format'
import { artistFields } from '../search/match'
import { NoResults } from '../search/NoResults'
import { useSearch, useSearchResults } from '../search/store'
import { useSources } from '../sources/store'
import { useArtists, useLibrary } from './store'
import { AddFolderPrompt } from './AddFolderPrompt'

/** Scroll position, kept while the user visits an album or artist page and comes back. */
const scroll: { offset: number; filter?: string } = { offset: 0 }

/**
 * Alphabetical grid of all artists with their album and song counts, virtualised by row,
 * filtered by the search bar.
 *
 * @requirement REQ-LIB-006
 * @requirement REQ-LIB-007
 * @see docs/srs/02-library.md
 */
export function ArtistsView() {
  const allArtists = useArtists()
  const artists = useSearchResults(allArtists, artistFields)
  const query = useSearch((s) => s.query)
  const hasSources = useSources((s) => s.sources.length > 0)
  const scanning = useLibrary((s) => Object.values(s.bySource).some((l) => l.scanning))

  if (!hasSources) return <AddFolderPrompt headingId="artists-heading" view="Artists" what="artists" />

  return (
    <section className="library-view" aria-labelledby="artists-heading">
      <header className="view-header">
        <ViewHeading view="Artists" id="artists-heading" />
        <span className="muted">
          {artists.length.toLocaleString()} {artists.length === 1 ? 'artist' : 'artists'}
          {scanning && ' · scanning…'}
        </span>
      </header>

      {allArtists.length === 0 ? (
        <p className="muted">{scanning ? 'Scanning your music…' : 'No artists found in your music folders.'}</p>
      ) : artists.length === 0 ? (
        <NoResults query={query} />
      ) : (
        <CardGrid
          items={artists}
          label="Artists"
          getKey={(artist) => artist.key}
          renderCard={(artist, coverSize) => (
            <Card
              className="artist-card"
              cover={<Cover coverId={artist.albums.find((a) => a.coverId)?.coverId} size={coverSize} />}
              title={artist.name}
              subtitle={countsOf(artist.albums.length, artist.songs.length)}
              onClick={() => navigationStore.getState().open({ view: 'Artists', artistKey: artist.key })}
            />
          )}
          scroll={scroll}
          filter={query}
        />
      )}
    </section>
  )
}
