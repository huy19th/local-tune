import { useState } from 'react'
import { BackButton } from '../../app/BackButton'
import { countsOf } from '../../ui/format'
import { PlayIcon } from '../../ui/icons'
import { playSongs } from '../player/player'
import { AddToPlaylistMenu } from '../playlists/AddToPlaylistMenu'
import { albumColumn } from '../song-list/songColumns'
import { SongList } from '../song-list/SongList'
import { openBatchTagEditor } from '../tags/editor'
import { AlbumCard } from './AlbumsView'
import { artistKeyOf } from './grouping'
import { useArtists } from './store'

/**
 * One artist: their albums and songs, "Play all", "Add to playlist" and "Edit tags" (all their songs).
 *
 * @requirement REQ-LIB-006
 * @requirement REQ-TAG-004
 * @see docs/srs/02-library.md
 * @see docs/srs/06-tags.md
 */
export function ArtistPage({ artistKey }: { artistKey: string }) {
  const artist = useArtists().find((a) => a.key === artistKey)
  // The list's "Select" button goes with the page's action buttons.
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null)

  if (!artist) {
    return (
      <section aria-labelledby="artist-heading">
        <BackButton />
        <h1 id="artist-heading">Artist not found</h1>
        <p className="muted">This artist is no longer in your library.</p>
      </section>
    )
  }

  return (
    <section className="detail-page" aria-labelledby="artist-heading">
      <BackButton />
      <header className="detail-header">
        <div className="detail-info">
          <span className="detail-kind muted">Artist</span>
          <h1 id="artist-heading">{artist.name}</h1>
          <p className="detail-meta muted">{countsOf(artist.albums.length, artist.songs.length)}</p>
          <div className="detail-actions" ref={setToolbar}>
            <button type="button" className="primary play-all" onClick={() => playSongs(artist.songs)}>
              <PlayIcon size={18} /> Play all
            </button>
            <AddToPlaylistMenu songIds={artist.songs.map((s) => s.id)} label="Add to playlist" variant="button" />
            <button type="button" onClick={() => void openBatchTagEditor(artist.songs)}>
              Edit tags
            </button>
          </div>
        </div>
      </header>

      <h2 id="artist-albums">Albums</h2>
      <ul className="album-row" aria-labelledby="artist-albums">
        {artist.albums.map((album) => (
          <li key={album.key}>
            <AlbumCard
              album={album}
              coverSize={160}
              // Only worth showing when the album is credited to someone else (compilations, guest tracks).
              subtitle={artistKeyOf(album.artist) === artist.key ? (album.year?.toString() ?? '') : album.artist}
            />
          </li>
        ))}
      </ul>

      <h2>Songs</h2>
      <SongList key={artist.key} toolbar={toolbar} songs={artist.songs} label="Artist songs" columns={[albumColumn]} />
    </section>
  )
}
