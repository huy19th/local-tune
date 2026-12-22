import { useState } from 'react'
import { navigationStore } from '../../app/navigation'
import { Cover } from '../../ui/Cover'
import { formatDuration } from '../../ui/format'
import { AddToQueueIcon, EditIcon, PauseIcon, PlayIcon, ShuffleIcon } from '../../ui/icons'
import { showToast } from '../../ui/toastStore'
import { playerStore, playShuffled, playSongs, usePlayer } from '../player/player'
import { AddToPlaylistMenu } from '../playlists/AddToPlaylistMenu'
import type { TrackColumn } from '../song-list/songColumns'
import { SongList } from '../song-list/SongList'
import { openBatchTagEditor } from '../tags/editor'
import { CoverHeader } from './CoverHeader'
import { artistKeyOf } from './grouping'
import { useAlbums, useArtists } from './store'

/**
 * One album: cover, name, artist, songs in disc + track order, and icon buttons to play / pause the album, add it
 * to a playlist, add it to the queue, and edit the tags of all its songs.
 *
 * @requirement REQ-LIB-005
 * @requirement REQ-PLAY-005
 * @requirement REQ-UI-022
 * @requirement REQ-UI-019
 * @requirement REQ-TAG-004
 * @see docs/srs/02-library.md
 * @see docs/srs/07-ui.md
 * @see docs/srs/06-tags.md
 */
export function AlbumPage({ albumKey }: { albumKey: string }) {
  const album = useAlbums().find((a) => a.key === albumKey)
  // The list's "Select" button goes with the page's action buttons.
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null)
  const artists = useArtists()
  const currentId = usePlayer((s) => (s.index >= 0 ? s.queue[s.index] : undefined))
  const status = usePlayer((s) => s.status)

  if (!album) {
    return (
      <section aria-labelledby="album-heading">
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

  const songIds = album.songs.map((s) => s.id)
  // While one of the album's songs is current, the button pauses and resumes it instead of restarting the album.
  const currentInAlbum = currentId !== undefined && songIds.includes(currentId)
  const albumPlaying = currentInAlbum && (status === 'playing' || status === 'loading')
  const playOrPause = () => {
    if (currentInAlbum && status !== 'idle') playerStore.getState().togglePlay()
    else playSongs(album.songs)
  }
  const addToQueue = () => {
    playerStore.getState().addToQueue(songIds)
    showToast(`Added “${album.name}” to the queue.`)
  }

  return (
    <section className="detail-page list-page" aria-labelledby="album-heading">
      <CoverHeader
        coverId={album.coverId}
        bar={{ name: album.name, playing: albumPlaying, playLabel: 'Play album', onPlay: playOrPause }}
      >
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
          <div className="detail-actions" ref={setToolbar}>
            <button
              type="button"
              className="icon-button play-button detail-play"
              aria-label={albumPlaying ? 'Pause' : 'Play album'}
              title={albumPlaying ? 'Pause' : 'Play album'}
              onClick={playOrPause}
            >
              {albumPlaying ? <PauseIcon size={24} /> : <PlayIcon size={24} />}
            </button>
            <button
              type="button"
              className="icon-button shuffle-play"
              aria-label="Shuffle album"
              title="Shuffle play"
              onClick={() => playShuffled(songIds)}
            >
              <ShuffleIcon size={22} />
            </button>
            <AddToPlaylistMenu songIds={songIds} label="Add album to playlist" />
            <button
              type="button"
              className="icon-button"
              aria-label="Add album to queue"
              title="Add to queue"
              onClick={addToQueue}
            >
              <AddToQueueIcon size={20} />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Edit album tags"
              title="Edit tags"
              onClick={() => void openBatchTagEditor(album.songs)}
            >
              <EditIcon size={20} />
            </button>
          </div>
        </div>
      </CoverHeader>

      <SongList
        key={album.key}
        toolbar={toolbar}
        songs={album.songs}
        label="Album songs"
        trackNumbers
        // Disc number only on multi-disc albums.
        columns={discs > 1 ? [discColumn] : []}
      />
    </section>
  )
}

const discColumn: TrackColumn = { key: 'disc', label: 'Disc', width: '3rem', wide: true, render: (s) => s.disc ?? 1 }
