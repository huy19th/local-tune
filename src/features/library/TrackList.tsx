import type { SongRecord } from '../../db/schema'
import { Cover } from '../../ui/Cover'
import { formatDuration } from '../../ui/format'
import { LockIcon, PlayIcon } from '../../ui/icons'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { usePlayer } from '../player/player'
import { AddToPlaylistMenu } from '../playlists/AddToPlaylistMenu'
import { sourcesStore } from '../sources/store'
import { playSongs, useIsUnavailable } from './helpers'

/**
 * A short, non-virtualised song list for album, artist and favorites pages: play button (or track number),
 * title, one detail column, duration, and the row actions (favorite, add to playlist). Highlights the current
 * song and marks unavailable ones.
 *
 * @requirement REQ-LIB-005
 * @requirement REQ-LIB-006
 * @requirement REQ-FAV-001
 * @requirement REQ-PL-002
 * @see docs/srs/02-library.md
 */
export function TrackList({
  songs,
  label,
  detail,
  showCover = false,
  onPlay = (index) => playSongs(songs, index),
}: {
  songs: readonly SongRecord[]
  label: string
  /** Text of the column between the title and the duration (e.g. artist or album). */
  detail: (song: SongRecord) => string | undefined
  showCover?: boolean
  /** Plays the list from `index`; by default queues the whole list. */
  onPlay?: (index: number) => void
}) {
  const currentId = usePlayer((s) => (s.index >= 0 ? s.queue[s.index] : undefined))
  const isUnavailable = useIsUnavailable()

  return (
    <ol aria-label={label} className="track-list">
      {songs.map((song, index) => {
        const unavailable = isUnavailable(song)
        const current = song.id === currentId
        return (
          <li
            key={song.id}
            className={`track-row${current ? ' current' : ''}${unavailable ? ' unavailable' : ''}`}
            aria-current={current ? 'true' : undefined}
            onDoubleClick={() => onPlay(index)}
            title={unavailable ? 'Its folder needs access — play to restore it' : undefined}
          >
            <span className="track-play">
              <span className="track-number muted" aria-hidden="true">
                {showCover ? '' : (song.track ?? '')}
              </span>
              <button type="button" className="icon-button" aria-label={`Play ${song.title}`} onClick={() => onPlay(index)}>
                {unavailable ? <LockIcon size={16} /> : <PlayIcon size={16} />}
              </button>
            </span>
            <span className="col-title">
              {showCover && <Cover coverId={song.coverId} size={36} />}
              <span className="song-title">{song.title}</span>
            </span>
            <span className="track-detail muted">{detail(song)}</span>
            <span className="col-duration muted">{formatDuration(song.duration)}</span>
            <SongActions song={song} />
            {unavailable && <span className="visually-hidden">(needs access)</span>}
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Row actions shared by every song list: favorite toggle and "Add to playlist".
 *
 * @requirement REQ-FAV-001
 * @requirement REQ-PL-002
 * @see docs/srs/04-favorites.md
 */
export function SongActions({ song }: { song: SongRecord }) {
  return (
    <span className="song-actions">
      <FavoriteButton songId={song.id} title={song.title} />
      <AddToPlaylistMenu songIds={[song.id]} songTitle={song.title} label={`Add ${song.title} to playlist`} />
    </span>
  )
}

/** Empty state for library views when no music folder has been added yet. */
export function AddFolderPrompt({ headingId, title, what }: { headingId: string; title: string; what: string }) {
  return (
    <section className="empty-view" aria-labelledby={headingId}>
      <h1 id={headingId}>{title}</h1>
      <p className="muted">Add a music folder to see your {what} here.</p>
      <button type="button" className="primary" onClick={() => void sourcesStore.getState().addFolder()}>
        Add folder
      </button>
    </section>
  )
}
