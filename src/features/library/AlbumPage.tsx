import { BackButton } from '../../app/BackButton'
import { navigationStore } from '../../app/navigation'
import { Cover } from '../../ui/Cover'
import { formatDuration } from '../../ui/format'
import { PlayIcon } from '../../ui/icons'
import { AddToPlaylistMenu } from '../playlists/AddToPlaylistMenu'
import { artistKeyOf } from './grouping'
import { useAlbums, useArtists } from './store'
import { playSongs } from './helpers'
import { TrackList } from './TrackList'

/**
 * One album: cover, name, artist, songs in disc + track order, and "Play album".
 *
 * @requirement REQ-LIB-005
 * @see docs/srs/02-library.md
 */
export function AlbumPage({ albumKey }: { albumKey: string }) {
  const album = useAlbums().find((a) => a.key === albumKey)
  const artists = useArtists()

  if (!album) {
    return (
      <section aria-labelledby="album-heading">
        <BackButton />
        <h1 id="album-heading">Album not found</h1>
        <p className="muted">This album is no longer in your library.</p>
      </section>
    )
  }

  const duration = album.songs.reduce((total, song) => total + (song.duration ?? 0), 0)
  const discs = new Set(album.songs.map((s) => s.disc ?? 1)).size
  const showArtist = (artist: string) => () =>
    navigationStore.getState().open({ view: 'Artists', artistKey: artistKeyOf(artist) })
  // Artists come from track artist tags only (REQ-LIB-006), so an album artist such as "Various Artists"
  // may have no artist page to open.
  const albumArtistKey = artistKeyOf(album.artist)
  const hasArtistPage = artists.some((a) => a.key === albumArtistKey)

  return (
    <section className="detail-page" aria-labelledby="album-heading">
      <BackButton />
      <header className="detail-header">
        <Cover coverId={album.coverId} size={200} />
        <div className="detail-info">
          <span className="detail-kind muted">Album</span>
          <h1 id="album-heading">{album.name}</h1>
          <p className="detail-meta">
            {hasArtistPage ? (
              <button type="button" className="link-button" onClick={showArtist(album.artist)}>
                {album.artist}
              </button>
            ) : (
              <span>{album.artist}</span>
            )}
            <span className="muted">
              {album.year && ` · ${album.year}`} · {album.songs.length} {album.songs.length === 1 ? 'song' : 'songs'} ·{' '}
              {formatDuration(duration)}
            </span>
          </p>
          <div className="detail-actions">
            <button type="button" className="primary play-all" onClick={() => playSongs(album.songs)}>
              <PlayIcon size={18} /> Play album
            </button>
            <AddToPlaylistMenu songIds={album.songs.map((s) => s.id)} label="Add to playlist" variant="button" />
          </div>
        </div>
      </header>

      <TrackList
        songs={album.songs}
        label="Album songs"
        // Track artist only where it differs from the album artist (e.g. compilations, "feat." tracks);
        // disc number only on multi-disc albums.
        detail={(song) =>
          [song.artist !== album.artist ? song.artist : undefined, discs > 1 ? `Disc ${song.disc ?? 1}` : undefined]
            .filter(Boolean)
            .join(' · ')
        }
      />
    </section>
  )
}
