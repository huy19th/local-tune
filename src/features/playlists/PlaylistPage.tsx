import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useRef, useState } from 'react'
import { BackButton } from '../../app/BackButton'
import { navigationStore } from '../../app/navigation'
import type { SongRecord } from '../../db/schema'
import { Cover, CoverMosaic } from '../../ui/Cover'
import { ConfirmDialog, NameDialog } from '../../ui/Dialog'
import { formatDuration } from '../../ui/format'
import { CloseIcon, DragIcon, PlayIcon } from '../../ui/icons'
import { useScrollbarWidth } from '../../ui/useScrollbarWidth'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { fileNameOf, playSkippingUnavailable, useIsIdUnavailable } from '../library/helpers'
import { useAlbumByKey, useLibrary } from '../library/store'
import { albumColumn, artistColumn, columnClass, songTableStyle } from '../library/songColumns'
import { PlayButton, SongTableHeader } from '../library/TrackList'
import { usePlayer } from '../player/player'
import { playlistCoverIds, playlistsStore, playlistSummary, usePlaylists } from './store'

const COLUMNS = [artistColumn, albumColumn]

/**
 * One playlist: its picture, songs in order (drag to reorder, remove), count and total length, play, rename and
 * delete.
 *
 * @requirement REQ-PL-001
 * @requirement REQ-PL-002
 * @requirement REQ-PL-003
 * @requirement REQ-UI-003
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
  const listRef = useRef<HTMLOListElement>(null)
  useScrollbarWidth(listRef)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  if (!playlist) {
    return (
      <section aria-labelledby="playlist-heading">
        <BackButton />
        <h1 id="playlist-heading">Playlist not found</h1>
        <p className="muted">This playlist was deleted.</p>
      </section>
    )
  }

  const { songIds } = playlist
  const play = (index?: number) => playSkippingUnavailable(songIds, isUnavailable, index)
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    void playlistsStore.getState().move(playlist.id, songIds.indexOf(String(active.id)), songIds.indexOf(String(over.id)))
  }

  return (
    <section className="detail-page list-page" aria-labelledby="playlist-heading">
      <BackButton />
      <header className="detail-header">
        <CoverMosaic coverIds={playlistCoverIds(playlist, songById, albumByKey)} size={200} />
        <div className="detail-info">
          <span className="detail-kind muted">Playlist</span>
          <h1 id="playlist-heading">{playlist.name}</h1>
          <p className="detail-meta muted" data-testid="playlist-summary">
            {playlistSummary(playlist, songById)}
          </p>
          <div className="detail-actions">
            <button type="button" className="primary play-all" disabled={songIds.length === 0} onClick={() => play()}>
              <PlayIcon size={18} /> Play
            </button>
            <button type="button" onClick={() => setDialog('rename')}>
              Rename
            </button>
            <button type="button" onClick={() => setDialog('delete')}>
              Delete
            </button>
          </div>
        </div>
      </header>

      {songIds.length === 0 ? (
        <p className="muted">
          This playlist is empty. Add songs with “Add to playlist” in Songs, on an album or artist page, or in Favorites.
        </p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={songIds} strategy={verticalListSortingStrategy}>
            <div className="song-table" style={songTableStyle(['24px', '36px'], COLUMNS)}>
              <SongTableHeader leading={['', '']} columns={COLUMNS} />
              <ol className="track-list" aria-label="Playlist songs" ref={listRef}>
                {songIds.map((songId, index) => (
                  <PlaylistRow
                    key={songId}
                    playlistId={playlist.id}
                    songId={songId}
                    song={songById.get(songId)}
                    // Before the index loads, a song missing from it may still exist: don't call it missing yet.
                    missing={songsLoaded && !songById.has(songId)}
                    unavailable={isUnavailable(songId)}
                    onPlay={() => play(index)}
                  />
                ))}
              </ol>
            </div>
          </SortableContext>
        </DndContext>
      )}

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

function PlaylistRow({
  playlistId,
  songId,
  song,
  missing,
  unavailable,
  onPlay,
}: {
  playlistId: string
  songId: string
  song: SongRecord | undefined
  missing: boolean
  unavailable: boolean
  onPlay: () => void
}) {
  const current = usePlayer((s) => s.index >= 0 && s.queue[s.index] === songId)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: songId })
  const title = song?.title ?? fileNameOf(songId)

  return (
    <li
      ref={setNodeRef}
      className={`song-row playlist-row-item${current ? ' current' : ''}${unavailable ? ' unavailable' : ''}${isDragging ? ' dragging' : ''}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-current={current ? 'true' : undefined}
      onDoubleClick={missing ? undefined : onPlay}
      title={missing ? 'No longer in your library' : unavailable ? 'Its folder needs access — play to restore it' : undefined}
    >
      <span className="song-select">
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="icon-button drag-handle"
          aria-label={`Reorder ${title}`}
          {...attributes}
          {...listeners}
        >
          <DragIcon size={16} />
        </button>
      </span>
      <span className="song-play">
        <PlayButton
          title={title}
          current={current}
          unavailable={unavailable && !missing}
          disabled={missing}
          onPlay={onPlay}
        />
      </span>
      <span className="col-title">
        <Cover coverId={song?.coverId} size={36} />
        <span className="song-title">{title}</span>
      </span>
      {missing || !song ? (
        <>
          <span className="col-artist muted">{missing ? 'Not in your library' : ''}</span>
          <span className={columnClass(albumColumn)} />
        </>
      ) : (
        COLUMNS.map((c) => (
          <span key={c.key} className={columnClass(c)}>
            {c.render(song)}
          </span>
        ))
      )}
      <span className="col-duration muted">{formatDuration(song?.duration)}</span>
      <span className="song-actions">
        {song && <FavoriteButton songId={song.id} title={song.title} />}
        <button
          type="button"
          className="icon-button"
          aria-label={`Remove ${title} from playlist`}
          title="Remove from playlist"
          onClick={() => void playlistsStore.getState().removeSong(playlistId, songId)}
        >
          <CloseIcon size={18} />
        </button>
      </span>
      {unavailable && <span className="visually-hidden">{missing ? '(not in your library)' : '(needs access)'}</span>}
    </li>
  )
}
