import { useVirtualizer } from '@tanstack/react-virtual'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { SongRecord } from '../../db/schema'
import { Cover } from '../../ui/Cover'
import { formatDuration } from '../../ui/format'
import { LockIcon, PlayIcon } from '../../ui/icons'
import { playerStore, usePlayer } from '../player/player'
import { AddToPlaylistMenu } from '../playlists/AddToPlaylistMenu'
import { useSources } from '../sources/store'
import { sortSongs, type SortKey } from './sort'
import { SongActions } from './TrackList'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'title', label: 'Title' },
  { key: 'artist', label: 'Artist' },
  { key: 'album', label: 'Album' },
  { key: 'addedAt', label: 'Added' },
  { key: 'duration', label: 'Time' },
]

const ROW_HEIGHT = 56

/**
 * A full-height song list with a heading, used by the Songs and Favorites views: sortable columns, row
 * selection (shift-click for a range) with "Add to playlist", and the row actions. Playing a song queues
 * the whole list in its current order, starting from that song.
 *
 * @requirement REQ-LIB-004
 * @requirement REQ-SRC-003
 * @requirement REQ-PL-002
 * @requirement REQ-FAV-002
 * @see docs/srs/02-library.md
 */
export function SongTable({
  songs,
  title,
  headingId,
  listLabel,
  status,
  empty,
  children,
}: {
  songs: readonly SongRecord[]
  title: string
  headingId: string
  /** Accessible name of the list. */
  listLabel: string
  /** Extra text after the song count, e.g. " · scanning…". */
  status?: string
  /** Shown instead of the list when there are no songs. */
  empty: ReactNode
  /** Shown between the heading and the list, e.g. notices. */
  children?: ReactNode
}) {
  const sources = useSources((s) => s.sources)
  const currentId = usePlayer((s) => (s.index >= 0 ? s.queue[s.index] : undefined))
  const isPlaying = usePlayer((s) => s.status === 'playing')
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'title', descending: false })

  const sorted = useMemo(() => sortSongs(songs, sort.key, sort.descending), [songs, sort])
  const accessBySource = useMemo(() => new Map(sources.map((s) => [s.id, s.access])), [sources])

  // Selected songs (REQ-PL-002: add a selection of several songs to a playlist). Shift-click selects a range.
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const anchor = useRef<number | null>(null)
  const selectedIds = useMemo(() => sorted.filter((s) => selected.has(s.id)).map((s) => s.id), [sorted, selected])
  const allSelected = sorted.length > 0 && selectedIds.length === sorted.length

  const toggleSelected = (index: number, range: boolean) => {
    const song = sorted[index]!
    const next = new Set(selected)
    if (range && anchor.current !== null) {
      const [from, to] = [Math.min(anchor.current, index), Math.max(anchor.current, index)]
      for (const s of sorted.slice(from, to + 1)) next.add(s.id)
    } else if (next.has(song.id)) next.delete(song.id)
    else next.add(song.id)
    anchor.current = index
    setSelected(next)
  }

  const scrollRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual returns fresh functions each render
  const virtualizer = useVirtualizer({
    count: sorted.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  })

  const play = (index: number) => void playerStore.getState().playList(sorted.map((s) => s.id), index)
  const toggleSort = (key: SortKey) =>
    setSort((current) => ({ key, descending: current.key === key ? !current.descending : false }))

  return (
    <section className={`songs-view${selectedIds.length ? ' selecting' : ''}`} aria-labelledby={headingId}>
      <header className="view-header">
        <h1 id={headingId}>{title}</h1>
        {selectedIds.length > 0 ? (
          <div className="selection-bar" role="toolbar" aria-label="Selected songs">
            <span>{selectedIds.length.toLocaleString()} selected</span>
            <AddToPlaylistMenu songIds={selectedIds} label="Add to playlist" variant="button" />
            <button type="button" onClick={() => setSelected(new Set())}>
              Clear selection
            </button>
          </div>
        ) : (
          <span className="muted">
            {songs.length.toLocaleString()} {songs.length === 1 ? 'song' : 'songs'}
            {status}
          </span>
        )}
      </header>

      {children}

      {songs.length === 0 ? (
        empty
      ) : (
        <>
          <div className="song-row song-header" role="presentation">
            <span className="song-select">
              <input
                type="checkbox"
                aria-label="Select all songs"
                checked={allSelected}
                onChange={() => setSelected(allSelected ? new Set() : new Set(sorted.map((s) => s.id)))}
              />
            </span>
            <span />
            {COLUMNS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                className={`col-${key}`}
                aria-label={`Sort by ${label.toLowerCase()}`}
                aria-pressed={sort.key === key}
                onClick={() => toggleSort(key)}
              >
                {label}
                {sort.key === key && <span aria-hidden="true">{sort.descending ? ' ↓' : ' ↑'}</span>}
              </button>
            ))}
            <span />
          </div>

          <div className="song-scroll" ref={scrollRef}>
            <ul aria-label={listLabel} className="song-list" style={{ height: virtualizer.getTotalSize() }}>
              {virtualizer.getVirtualItems().map((item) => {
                const song = sorted[item.index]!
                const unavailable = accessBySource.get(song.sourceId) !== 'granted'
                const current = song.id === currentId
                const isSelected = selected.has(song.id)
                return (
                  <li
                    key={song.id}
                    className={`song-row${current ? ' current' : ''}${unavailable ? ' unavailable' : ''}${isSelected ? ' selected' : ''}`}
                    aria-current={current ? 'true' : undefined}
                    style={{ transform: `translateY(${item.start}px)`, height: ROW_HEIGHT }}
                    onDoubleClick={() => play(item.index)}
                    title={unavailable ? 'Its folder needs access — play to restore it' : undefined}
                  >
                    <span className="song-select">
                      <input
                        type="checkbox"
                        aria-label={`Select ${song.title}`}
                        checked={isSelected}
                        // Handled on click, which carries the Shift key; onChange alone can't tell a range.
                        onChange={() => {}}
                        onClick={(e) => toggleSelected(item.index, e.shiftKey)}
                        onDoubleClick={(e) => e.stopPropagation()}
                      />
                    </span>
                    <span className="song-play">
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Play ${song.title}`}
                        onClick={() => play(item.index)}
                      >
                        {unavailable ? <LockIcon size={16} /> : current && isPlaying ? <EqualizerIcon /> : <PlayIcon size={16} />}
                      </button>
                    </span>
                    <span className="col-title">
                      <Cover coverId={song.coverId} size={36} />
                      <span className="song-title">{song.title}</span>
                    </span>
                    <span className="col-artist">{song.artist}</span>
                    <span className="col-album">{song.album}</span>
                    <span className="col-addedAt muted">{new Date(song.addedAt).toLocaleDateString()}</span>
                    <span className="col-duration muted">{formatDuration(song.duration)}</span>
                    <SongActions song={song} />
                    {unavailable && <span className="visually-hidden">(needs access)</span>}
                  </li>
                )
              })}
            </ul>
          </div>
        </>
      )}
    </section>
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
