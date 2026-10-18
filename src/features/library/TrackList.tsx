import { useRef, type ReactNode } from 'react'
import type { View } from '../../app/navigation'
import { ViewHeading } from '../../app/ViewHeading'
import type { SongRecord } from '../../db/schema'
import { Cover } from '../../ui/Cover'
import { formatDuration } from '../../ui/format'
import { EditIcon, LockIcon, PauseIcon, PlayIcon } from '../../ui/icons'
import { useScrollbarWidth } from '../../ui/useScrollbarWidth'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { playerStore, usePlayer } from '../player/player'
import { AddToPlaylistMenu } from '../playlists/AddToPlaylistMenu'
import { sourcesStore } from '../sources/store'
import { openTagEditor } from '../tags/editor'
import { playSongs, useIsUnavailable } from './helpers'
import { columnClass, songTableStyle, type TrackColumn } from './songColumns'

/** The column labels above a song table's list. */
export function SongTableHeader({ leading, columns }: { leading: readonly ReactNode[]; columns: readonly TrackColumn[] }) {
  return (
    <div className="song-row song-header" role="presentation">
      {leading.map((cell, i) => (
        <span key={i} className="col-lead">
          {cell}
        </span>
      ))}
      <span className="col-title">Title</span>
      {columns.map((c) => (
        <span key={c.key} className={columnClass(c)}>
          {c.label}
        </span>
      ))}
      <span className="col-duration">Time</span>
      <span />
    </div>
  )
}

/**
 * A short, non-virtualised song table for album and artist pages, in the same form as the Songs view: play
 * button (or track number), title, the given columns, duration, and the row actions (favorite, add to
 * playlist). Highlights the current song and marks unavailable ones.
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
  columns,
  showCover = false,
  onPlay = (index) => playSongs(songs, index),
}: {
  songs: readonly SongRecord[]
  label: string
  /** Columns between the title and the duration (e.g. artist, album). */
  columns: readonly TrackColumn[]
  /** Cover next to the title; otherwise the track number in place of the play button. */
  showCover?: boolean
  /** Plays the list from `index`; by default queues the whole list. */
  onPlay?: (index: number) => void
}) {
  const currentId = usePlayer((s) => (s.index >= 0 ? s.queue[s.index] : undefined))
  const isUnavailable = useIsUnavailable()
  const listRef = useRef<HTMLOListElement>(null)
  useScrollbarWidth(listRef)

  return (
    <div className="song-table" style={songTableStyle(['36px'], columns)}>
      <SongTableHeader leading={[showCover ? '' : '#']} columns={columns} />
      <ol aria-label={label} className="track-list" ref={listRef}>
        {songs.map((song, index) => {
          const unavailable = isUnavailable(song)
          const current = song.id === currentId
          return (
            <li
              key={song.id}
              className={`song-row${current ? ' current' : ''}${unavailable ? ' unavailable' : ''}`}
              aria-current={current ? 'true' : undefined}
              onDoubleClick={() => onPlay(index)}
              title={unavailable ? 'Its folder needs access — play to restore it' : undefined}
            >
              <span className="song-play">
                <span className="track-number muted" aria-hidden="true">
                  {showCover ? '' : (song.track ?? '')}
                </span>
                <PlayButton
                  title={song.title}
                  current={current}
                  unavailable={unavailable}
                  onPlay={() => onPlay(index)}
                />
              </span>
              <span className="col-title">
                {showCover && <Cover coverId={song.coverId} size={36} />}
                <span className="song-title">{song.title}</span>
              </span>
              {columns.map((c) => (
                <span key={c.key} className={columnClass(c)}>
                  {c.render(song)}
                </span>
              ))}
              <span className="col-duration muted">{formatDuration(song.duration)}</span>
              <SongActions song={song} />
              {unavailable && <span className="visually-hidden">(needs access)</span>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/**
 * A row's play button, shown on hover or keyboard focus (a lock, always shown, when its folder needs access).
 * While the row's song plays it shows an equalizer, and a pause button on hover; once paused it hides again,
 * and playing it resumes the song instead of restarting it.
 *
 * @requirement REQ-PLAY-001
 * @see docs/srs/03-playback.md
 */
export function PlayButton({
  title,
  current,
  unavailable,
  disabled,
  onPlay,
}: {
  title: string
  current: boolean
  unavailable: boolean
  disabled?: boolean
  onPlay: () => void
}) {
  const status = usePlayer((s) => (current && !unavailable ? s.status : undefined))
  const togglePlay = () => playerStore.getState().togglePlay()
  if (status === 'playing')
    return (
      <button type="button" className="icon-button is-playing" aria-label={`Pause ${title}`} onClick={togglePlay}>
        <EqualizerIcon />
        <PauseIcon size={16} />
      </button>
    )
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={`Play ${title}`}
      disabled={disabled}
      onClick={status === 'paused' ? togglePlay : onPlay}
    >
      {unavailable ? <LockIcon size={16} /> : <PlayIcon size={16} />}
    </button>
  )
}

function EqualizerIcon() {
  return (
    <span className="equalizer" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  )
}

/**
 * Row actions shared by every song list: favorite toggle, "Add to playlist" and "Edit tags".
 *
 * @requirement REQ-FAV-001
 * @requirement REQ-PL-002
 * @requirement REQ-TAG-001
 * @see docs/srs/04-favorites.md
 * @see docs/srs/06-tags.md
 */
export function SongActions({ song }: { song: SongRecord }) {
  return (
    <span className="song-actions">
      <FavoriteButton songId={song.id} title={song.title} />
      <AddToPlaylistMenu songIds={[song.id]} songTitle={song.title} label={`Add ${song.title} to playlist`} />
      <button
        type="button"
        className="icon-button"
        aria-label={`Edit tags of ${song.title}`}
        title="Edit tags"
        onClick={() => void openTagEditor(song)}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <EditIcon size={18} />
      </button>
    </span>
  )
}

/** Empty state for library views when no music folder has been added yet. */
export function AddFolderPrompt({ headingId, view, what }: { headingId: string; view: View; what: string }) {
  return (
    <section className="empty-view" aria-labelledby={headingId}>
      <ViewHeading view={view} id={headingId} />
      <p className="muted">Add a music folder to see your {what} here.</p>
      <button type="button" className="primary" onClick={() => void sourcesStore.getState().addFolder()}>
        Add folder
      </button>
    </section>
  )
}
