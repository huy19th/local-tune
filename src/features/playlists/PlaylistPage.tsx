import { useMemo, useState } from 'react'
import { navigationStore } from '../../app/navigation'
import { CoverMosaic } from '../../ui/Cover'
import { ConfirmDialog, NameDialog } from '../../ui/Dialog'
import { CloseIcon, PauseIcon, PlayIcon, ShuffleIcon } from '../../ui/icons'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { useAlbumByKey, useLibrary } from '../library/store'
import { CoverHeader } from '../library/CoverHeader'
import { playerStore, playShuffled, playSkippingUnavailable, usePlayer } from '../player/player'
import { fileNameOf, useIsIdUnavailable } from '../song-list/availability'
import { albumColumn, isPlaceholder, type ListSong } from '../song-list/songColumns'
import { SongList } from '../song-list/SongList'
import { exportPlaylist } from './m3uFiles'
import { playlistCoverIds, playlistsStore, playlistSummary, usePlaylists } from './store'

const COLUMNS = [albumColumn]

/**
 * One playlist: its picture, songs in order (drag to reorder, remove), count and total length, play, rename and
 * delete.
 *
 * @requirement REQ-PL-001
 * @requirement REQ-PL-002
 * @requirement REQ-PL-003
 * @requirement REQ-PL-004
 * @requirement REQ-UI-022
 * @requirement REQ-UI-019
 * @see docs/srs/05-playlists.md
 * @see docs/srs/07-ui.md
 */
export function PlaylistPage({ playlistId }: { playlistId: string }) {
  const playlist = usePlaylists((s) => s.playlists.find((p) => p.id === playlistId))
  const songById = useLibrary((s) => s.songById)
  const songsLoaded = useLibrary((s) => s.songsLoaded)
  const albumByKey = useAlbumByKey()
  const isUnavailable = useIsIdUnavailable()
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null)
  const currentId = usePlayer((s) => (s.index >= 0 ? s.queue[s.index] : undefined))
  const status = usePlayer((s) => s.status)
  // The list's "Select" button goes with the page's action buttons.
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null)
  const songs = useMemo<ListSong[]>(
    () =>
      (playlist?.songIds ?? []).map(
        // Before the index loads, a song missing from it may still exist: don't call it missing yet.
        (id) => songById.get(id) ?? { id, placeholder: songsLoaded ? 'missing' : 'loading' },
      ),
    [playlist, songById, songsLoaded],
  )

  if (!playlist) {
    return (
      <section aria-labelledby="playlist-heading">
        <h1 id="playlist-heading">Playlist not found</h1>
        <p className="muted">This playlist was deleted.</p>
      </section>
    )
  }

  const { songIds } = playlist
  const coverIds = playlistCoverIds(playlist, songById, albumByKey)
  // While one of its songs is current, the button pauses and resumes it instead of starting the playlist again.
  const currentInPlaylist = currentId !== undefined && songIds.includes(currentId)
  const playlistPlaying = currentInPlaylist && (status === 'playing' || status === 'loading')
  const playOrPause = () => {
    if (currentInPlaylist && status !== 'idle') playerStore.getState().togglePlay()
    else playSkippingUnavailable(songIds, isUnavailable)
  }

  return (
    <section className="detail-page list-page" aria-labelledby="playlist-heading">
      <CoverHeader
        coverId={coverIds[0]}
        bar={{ name: playlist.name, playing: playlistPlaying, playLabel: 'Play playlist', onPlay: playOrPause }}
      >
        <CoverMosaic coverIds={coverIds} size={200} />
        <div className="detail-info">
          <span className="detail-kind muted">Playlist</span>
          <h1 id="playlist-heading">{playlist.name}</h1>
          <p className="detail-meta muted" data-testid="playlist-summary">
            {playlistSummary(playlist, songById)}
          </p>
          <div className="detail-actions" ref={setToolbar}>
            <button
              type="button"
              className="icon-button play-button detail-play"
              aria-label={playlistPlaying ? 'Pause' : 'Play playlist'}
              title={playlistPlaying ? 'Pause' : 'Play playlist'}
              disabled={songIds.length === 0}
              onClick={playOrPause}
            >
              {playlistPlaying ? <PauseIcon size={24} /> : <PlayIcon size={24} />}
            </button>
            <button
              type="button"
              className="icon-button shuffle-play"
              aria-label="Shuffle playlist"
              title="Shuffle play"
              disabled={songIds.length === 0}
              onClick={() => playShuffled(songIds, (ids, index) => playSkippingUnavailable(ids, isUnavailable, index))}
            >
              <ShuffleIcon size={22} />
            </button>
            <button type="button" onClick={() => setDialog('rename')}>
              Rename
            </button>
            <button type="button" onClick={() => void exportPlaylist(playlist)}>
              Export
            </button>
            <button type="button" onClick={() => setDialog('delete')}>
              Delete
            </button>
          </div>
        </div>
      </CoverHeader>

      <SongList
        key={playlist.id}
        toolbar={toolbar}
        songs={songs}
        label="Playlist songs"
        columns={COLUMNS}
        empty={
          <p className="muted">
            This playlist is empty. Add songs with “Add to playlist” in Songs, on an album or artist page, or in Favorites.
          </p>
        }
        onMove={(from, to) => void playlistsStore.getState().move(playlist.id, from, to)}
        // Songs that can't play right now are left out of the queue (REQ-PL-003).
        onPlay={(ids, index) => playSkippingUnavailable(ids, isUnavailable, index)}
        rowActions={(song) => {
          const title = isPlaceholder(song) ? fileNameOf(song.id) : song.title
          return (
            <span className="song-actions">
              {!isPlaceholder(song) && <FavoriteButton songId={song.id} title={song.title} />}
              <button
                type="button"
                className="icon-button"
                aria-label={`Remove ${title} from playlist`}
                title="Remove from playlist"
                onClick={() => void playlistsStore.getState().removeSong(playlist.id, song.id)}
              >
                <CloseIcon size={18} />
              </button>
            </span>
          )
        }}
      />

      {dialog === 'rename' && (
        <NameDialog
          title="Rename playlist"
          submitLabel="Rename"
          initialName={playlist.name}
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            const result = await playlistsStore.getState().rename(playlist.id, name)
            return result.ok ? null : result.error
          }}
        />
      )}
      {dialog === 'delete' && (
        <ConfirmDialog
          title="Delete playlist?"
          message={<>“{playlist.name}” will be deleted. The songs stay in your library and on your disk.</>}
          confirmLabel="Delete"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await playlistsStore.getState().remove(playlist.id)
            navigationStore.getState().show('Playlists')
          }}
        />
      )}
    </section>
  )
}
