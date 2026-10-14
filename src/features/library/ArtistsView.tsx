import { navigationStore } from '../../app/navigation'
import { ViewHeading } from '../../app/ViewHeading'
import { Card, CardGrid } from '../../ui/CardGrid'
import { Cover } from '../../ui/Cover'
import { useSources } from '../sources/store'
import { countsOf } from './helpers'
import { useArtists, useLibrary } from './store'
import { AddFolderPrompt } from './TrackList'

/** Scroll position, kept while the user visits an album or artist page and comes back. */
const scroll = { offset: 0 }

/**
 * Alphabetical grid of all artists with their album and song counts, virtualised by row.
 *
 * @requirement REQ-LIB-006
 * @see docs/srs/02-library.md
 */
export function ArtistsView() {
  const artists = useArtists()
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

      {artists.length === 0 ? (
        <p className="muted">{scanning ? 'Scanning your music…' : 'No artists found in your music folders.'}</p>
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
              onClick={() => navigationStore.getState().show({ view: 'Artists', artistKey: artist.key })}
            />
          )}
          scroll={scroll}
        />
      )}
    </section>
  )
}
