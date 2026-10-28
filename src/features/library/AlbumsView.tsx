import { navigationStore } from '../../app/navigation'
import { ViewHeading } from '../../app/ViewHeading'
import { Card, CardGrid } from '../../ui/CardGrid'
import { Cover } from '../../ui/Cover'
import { albumFields } from '../search/match'
import { NoResults } from '../search/NoResults'
import { useSearch, useSearchResults } from '../search/store'
import { useSources } from '../sources/store'
import type { Album } from './grouping'
import { useAlbums, useLibrary } from './store'
import { AddFolderPrompt } from './AddFolderPrompt'

/** Scroll position, kept while the user visits an album or artist page and comes back. */
const scroll: { offset: number; filter?: string } = { offset: 0 }

/**
 * Grid of all albums, virtualised by row, filtered by the search bar.
 *
 * @requirement REQ-LIB-005
 * @requirement REQ-LIB-007
 * @see docs/srs/02-library.md
 */
export function AlbumsView() {
  const allAlbums = useAlbums()
  const albums = useSearchResults(allAlbums, albumFields)
  const query = useSearch((s) => s.query)
  const hasSources = useSources((s) => s.sources.length > 0)
  const scanning = useLibrary((s) => Object.values(s.bySource).some((l) => l.scanning))

  if (!hasSources) return <AddFolderPrompt headingId="albums-heading" view="Albums" what="albums" />

  return (
    <section className="library-view" aria-labelledby="albums-heading">
      <header className="view-header">
        <ViewHeading view="Albums" id="albums-heading" />
        <span className="muted">
          {albums.length.toLocaleString()} {albums.length === 1 ? 'album' : 'albums'}
          {scanning && ' · scanning…'}
        </span>
      </header>

      {allAlbums.length === 0 ? (
        <p className="muted">{scanning ? 'Scanning your music…' : 'No albums found in your music folders.'}</p>
      ) : albums.length === 0 ? (
        <NoResults query={query} />
      ) : (
        <CardGrid
          items={albums}
          label="Albums"
          getKey={(album) => album.key}
          renderCard={(album, coverSize) => <AlbumCard album={album} coverSize={coverSize} />}
          scroll={scroll}
          filter={query}
        />
      )}
    </section>
  )
}

/** An album's cover, name and artist; opens the album page. */
export function AlbumCard({ album, coverSize, subtitle }: { album: Album; coverSize: number; subtitle?: string }) {
  return (
    <Card
      cover={<Cover coverId={album.coverId} size={coverSize} />}
      title={album.name}
      subtitle={subtitle ?? album.artist}
      onClick={() => navigationStore.getState().open({ view: 'Albums', albumKey: album.key })}
    />
  )
}
