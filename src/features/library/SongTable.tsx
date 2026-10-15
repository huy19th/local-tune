import { useVirtualizer } from '@tanstack/react-virtual'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { navigationStore, type View } from '../../app/navigation'
import { ViewHeading } from '../../app/ViewHeading'
import type { SongRecord } from '../../db/schema'
import { Cover } from '../../ui/Cover'
import { formatDuration } from '../../ui/format'
import { CheckIcon, ClockIcon } from '../../ui/icons'
import { playerStore, usePlayer } from '../player/player'
import { AddToPlaylistMenu } from '../playlists/AddToPlaylistMenu'
import { useSources } from '../sources/store'
import { artistKeyOf } from './grouping'
import { sortSongs, type SortKey } from './sort'
import { PlayButton, SongActions } from './TrackList'

/** Column headers; one with an icon shows the icon instead of its label, which becomes its tooltip. */
const COLUMNS: { key: SortKey; label: string; icon?: ReactNode }[] = [
  { key: 'title', label: 'Title' },
  { key: 'album', label: 'Album' },
  { key: 'duration', label: 'Duration', icon: <ClockIcon size={16} /> },
]

const ROW_HEIGHT = 68

/**
 * A full-height song list with a heading, used by the Songs and Favorites views: sortable columns, row
 * selection (turned on with the "Select" button; shift-click for a range) with "Add to playlist", and the
 * row actions. The artists show under each title. Playing a song queues the whole list in its current
 * order, starting from that song.
 *
 * @requirement REQ-LIB-004
 * @requirement REQ-SRC-003
 * @requirement REQ-PL-002
 * @requirement REQ-FAV-002
 * @requirement REQ-UI-003
 * @see docs/srs/02-library.md
 * @see docs/srs/07-ui.md
 */
export function SongTable({
  songs,
  view,
  headingId,
  listLabel,
  status,
  empty,
  filter,
  children,
}: {
  songs: readonly SongRecord[]
  view: View
  headingId: string
  /** Accessible name of the list. */
  listLabel: string
  /** Extra text after the song count, e.g. " · scanning…". */
  status?: string
  /** Shown instead of the list when there are no songs. */
  empty: ReactNode
  /** The search the songs are filtered by (REQ-LIB-007); a new one starts the list at the top. */
  filter?: string
  /** Shown between the heading and the list, e.g. notices. */
  children?: ReactNode
}) {
  const sources = useSources((s) => s.sources)
  const currentId = usePlayer((s) => (s.index >= 0 ? s.queue[s.index] : undefined))
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'title', descending: false })

  const sorted = useMemo(() => sortSongs(songs, sort.key, sort.descending), [songs, sort])
  const accessBySource = useMemo(() => new Map(sources.map((s) => [s.id, s.access])), [sources])

  // Selected songs (REQ-PL-002: add a selection of several songs to a playlist). The checkboxes show only
  // in selection mode; shift-click selects a range.
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const anchor = useRef<number | null>(null)
  const selectedIds = useMemo(() => sorted.filter((s) => selected.has(s.id)).map((s) => s.id), [sorted, selected])
  const toggleSelecting = () => {
    if (selecting) setSelected(new Set())
    anchor.current = null
    setSelecting(!selecting)
  }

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
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [filter])
  // The width of the list's scrollbar, if it has one, so the rows can end at the page edge (see styles.css).
  // Re-measured when the list or its content resizes, which is when the scrollbar can come or go.
  const hasSongs = songs.length > 0
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const measure = () =>
      scroller.style.setProperty('--scrollbar-width', `${scroller.offsetWidth - scroller.clientWidth}px`)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(scroller)
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild)
    return () => observer.disconnect()
  }, [hasSongs])

  const play = (index: number) => void playerStore.getState().playList(sorted.map((s) => s.id), index)
  // Every artist and album name has a page (REQ-LIB-005, REQ-LIB-006): artist pages group by the artist tag.
  const openArtist = (artist: string) =>
    navigationStore.getState().open({ view: 'Artists', artistKey: artistKeyOf(artist) })
  const openAlbum = (albumKey: string) => navigationStore.getState().open({ view: 'Albums', albumKey })
  const toggleSort = (key: SortKey) =>
    setSort((current) => ({ key, descending: current.key === key ? !current.descending : false }))

  return (
    <section className={`songs-view${selecting ? ' selecting' : ''}`} aria-labelledby={headingId}>
      <header className="view-header">
        <ViewHeading view={view} id={headingId} />
      </header>
      <div className="song-summary">
        <span className="muted">
          {songs.length.toLocaleString()} {songs.length === 1 ? 'song' : 'songs'}
          {status}
        </span>
        {songs.length > 0 && (
          <button type="button" className="outline-button" aria-pressed={selecting} onClick={toggleSelecting}>
            <CheckIcon size={16} />
            {selecting ? 'Done' : 'Select'}
          </button>
        )}
        {selectedIds.length > 0 && (
          <div className="selection-bar" role="toolbar" aria-label="Selected songs">
            <span>{selectedIds.length.toLocaleString()} selected</span>
            <AddToPlaylistMenu songIds={selectedIds} label="Add to playlist" variant="button" />
            <button type="button" onClick={() => setSelected(new Set())}>
              Clear selection
            </button>
          </div>
        )}
      </div>

      {children}

      {songs.length === 0 ? (
        empty
      ) : (
        <>
          <div className="song-row song-header" role="presentation">
            <span />
            {COLUMNS.map(({ key, label, icon }) => (
              <button
                key={key}
                type="button"
                className={`col-${key}`}
                aria-label={`Sort by ${label.toLowerCase()}`}
                aria-pressed={sort.key === key}
                title={icon ? label : undefined}
                onClick={() => toggleSort(key)}
              >
                {icon ?? label}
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
                    {/* In selection mode the checkbox takes the play button's place, so the columns don't move. */}
                    {selecting ? (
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
                    ) : (
                      <span className="song-play">
                        <PlayButton
                          title={song.title}
                          current={current}
                          unavailable={unavailable}
                          onPlay={() => play(item.index)}
                        />
                      </span>
                    )}
                    <span className="col-title">
                      <Cover coverId={song.coverId} size={45} />
                      <span className="song-text">
                        <span className="song-title">{song.title}</span>
                        <button
                          type="button"
                          className="song-link song-artist muted"
                          onClick={() => openArtist(song.artist)}
                          onDoubleClick={(e) => e.stopPropagation()}
                        >
                          {song.artists?.join(', ') ?? song.artist}
                        </button>
                      </span>
                    </span>
                    <span className="col-album">
                      <button
                        type="button"
                        className="song-link muted"
                        onClick={() => openAlbum(song.albumKey)}
                        onDoubleClick={(e) => e.stopPropagation()}
                      >
                        {song.album}
                      </button>
                    </span>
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
