import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { createPortal } from 'react-dom'
import { songRowMetrics, useDisplayMetrics } from '../../app/display'
import { useIsPhone } from '../../app/phone'
import type { SongRecord } from '../../db/schema'
import { Cover } from '../../ui/Cover'
import { formatDuration } from '../../ui/format'
import { CheckIcon, ClockIcon, CloseIcon, DragIcon, EditIcon, LockIcon, PauseIcon, PlayIcon } from '../../ui/icons'
import { contextMenuPoint, type MenuPoint } from '../../ui/contextMenu'
import { offsetInPage, usePageScroll, visibleTopOf } from '../../ui/usePageScroll'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { ArtistLinks } from '../library/ArtistLinks'
import { songArtists } from '../library/grouping'
import { sortSongs, type SortKey } from '../library/sort'
import { playerStore, usePlayer } from '../player/player'
import { AddToPlaylistMenu } from '../playlists/AddToPlaylistMenu'
import { openBatchTagEditor } from '../tags/editor'
import { EqualizerIcon } from '../../ui/EqualizerIcon'
import { fileNameOf, useIsUnavailable } from './availability'
import { columnClass, isPlaceholder, songTableStyle, type ListSong, type TrackColumn } from './songColumns'
import { ActionMenu } from './ActionMenu'
import { songActions } from './songActions'
import { SongMenu } from './SongMenu'

export interface SongSort {
  key: SortKey
  descending: boolean
}

/** Sorted songs; placeholders, having nothing to sort by, go last. Without a sort, the given order. */
function sortList(songs: readonly ListSong[], sort: SongSort | null): readonly ListSong[] {
  if (!sort) return songs
  const records = songs.filter((s): s is SongRecord => !isPlaceholder(s))
  return [...sortSongs(records, sort.key, sort.descending), ...songs.filter(isPlaceholder)]
}

/**
 * The song list of every page (Songs, Favorites, album, artist, playlist), in one form: track number (album pages),
 * cover with a play button over it, title with the artists under it, the page's columns, duration and row actions. Headers sort
 * the list; the "Select" button turns on row selection (shift-click for a range) and shows the selection toolbar at
 * once: "Add to playlist", "Edit tags" and "Clear selection", disabled until a song is selected (REQ-LIB-010). Artist and album names open their pages. Highlights the current song and
 * marks unavailable ones. Playing a song (one click on its row, REQ-LIB-014, or the Play button over its cover,
 * REQ-LIB-013) plays the list in its shown order from that song on.
 *
 * Long lists (`virtual`) render only the rows in view; every list scrolls with its page (REQ-UI-022). Lists with
 * an order of their own (no `defaultSort`) keep it until a header is clicked, and a third click on a header restores
 * it; with `onMove` its rows can then be dragged to reorder them.
 *
 * Row and cover sizes follow the text size and density options (REQ-UI-006); after a change, a virtual list
 * keeps the same row at the top.
 *
 * Rows are also selected as in a file manager (REQ-LIB-008): Ctrl/Cmd+click toggles a row and Shift+click selects a
 * range, both turning selection on; while it is on, a plain click on a row toggles it; Escape ends it.
 * Right-clicking a row opens its "More options" menu at the pointer, or the selection's menu for a row of a selection
 * of several songs (REQ-LIB-009).
 *
 * @requirement REQ-LIB-004
 * @requirement REQ-LIB-005
 * @requirement REQ-LIB-006
 * @requirement REQ-LIB-008
 * @requirement REQ-LIB-009
 * @requirement REQ-LIB-010
 * @requirement REQ-LIB-013
 * @requirement REQ-LIB-014
 * @requirement REQ-SRC-003
 * @requirement REQ-FAV-001
 * @requirement REQ-PL-002
 * @requirement REQ-TAG-004
 * @requirement REQ-UI-022
 * @requirement REQ-UI-006
 * @requirement REQ-UI-012
 * @see docs/srs/02-library.md
 * @see docs/srs/05-playlists.md
 * @see docs/srs/06-tags.md
 * @see docs/srs/07-ui.md
 */
export function SongList({
  songs,
  label,
  columns,
  trackNumbers = false,
  defaultSort = null,
  virtual = false,
  filter,
  summary,
  toolbar,
  empty,
  children,
  onMove,
  onPlay = (songIds, index) => void playerStore.getState().playList(songIds, index),
  rowActions = (song) => (isPlaceholder(song) ? <span className="song-actions" /> : <SongActions song={song} />),
}: {
  songs: readonly ListSong[]
  /** Accessible name of the list. */
  label: string
  /** Columns between the title and the duration (e.g. album, disc). */
  columns: readonly TrackColumn[]
  /** Track number in place of the play button (album pages). */
  trackNumbers?: boolean
  /** The starting sort; without one the list starts in the given order. */
  defaultSort?: SongSort | null
  /** Renders only the rows in view (the page still scrolls as a whole): for lists of any length. */
  virtual?: boolean
  /** The search the songs are filtered by (REQ-LIB-007); a new one starts a virtual list at the top. */
  filter?: string
  /** Before the "Select" button, e.g. the song count. */
  summary?: ReactNode
  /**
   * Where the "Select" button and the selection toolbar go, e.g. a detail page's action buttons (null until
   * it mounts); by default a row above the list, after `summary`.
   */
  toolbar?: HTMLElement | null
  /** Shown instead of the list when there are no songs. */
  empty?: ReactNode
  /** Shown between the "Select" button and the list, e.g. notices. */
  children?: ReactNode
  /** Moves a song within the given order (drag and drop), offered while the list is in that order. */
  onMove?: (from: number, to: number) => void
  /** Plays the shown songs from `index`; by default queues them all. */
  onPlay?: (songIds: string[], index: number) => void
  /** The row's action buttons; by default favorite and "More options". */
  rowActions?: (song: ListSong) => ReactNode
}) {
  const currentId = usePlayer((s) => (s.index >= 0 ? s.queue[s.index] : undefined))
  const isUnavailable = useIsUnavailable()
  /**
   * What a row's Play button does (REQ-LIB-013), and a click on the row (REQ-LIB-014): pauses or resumes the current
   * song, otherwise plays the list from the row.
   */
  const playRow = (index: number) => {
    const song = sorted[index]!
    if (isPlaceholder(song) && song.placeholder === 'missing') return
    const unavailable = isPlaceholder(song) || isUnavailable(song)
    const { status, togglePlay } = playerStore.getState()
    if (song.id === currentId && !unavailable && (status === 'playing' || status === 'paused')) togglePlay()
    else onPlay(sortedIds, index)
  }
  const [sort, setSort] = useState<SongSort | null>(defaultSort)
  const sorted = useMemo(() => sortList(songs, sort), [songs, sort])
  const sortedIds = useMemo(() => sorted.map((s) => s.id), [sorted])
  const toggleSort = (key: SortKey) =>
    setSort((current) => {
      if (current?.key !== key) return { key, descending: false }
      if (!current.descending) return { key, descending: true }
      // A list with an order of its own (album, playlist...) goes back to it.
      return defaultSort ? { key, descending: false } : null
    })

  // Selected songs (REQ-PL-002: add a selection of several songs to a playlist). The checkboxes show only
  // in selection mode; shift-click selects a range.
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const anchor = useRef<number | null>(null)
  const selectedSongs = useMemo(
    () => sorted.filter((s): s is SongRecord => !isPlaceholder(s) && selected.has(s.id)),
    [sorted, selected],
  )
  const toggleSelecting = () => {
    if (selecting) setSelected(new Set())
    anchor.current = null
    setSelecting(!selecting)
  }
  const toggleSelected = (index: number, range: boolean) => {
    const song = sorted[index]!
    if (isPlaceholder(song)) return
    const next = new Set(selected)
    if (range && anchor.current !== null) {
      const [from, to] = [Math.min(anchor.current, index), Math.max(anchor.current, index)]
      for (const s of sorted.slice(from, to + 1)) if (!isPlaceholder(s)) next.add(s.id)
    } else if (next.has(song.id)) next.delete(song.id)
    else next.add(song.id)
    anchor.current = index
    setSelected(next)
  }

  // REQ-LIB-008: clicking a row, as in a file manager. Ctrl/Cmd and Shift turn selection on (not on phones, where
  // the "Select" button does); while it is on, a plain click toggles the row. Links and buttons keep their action.
  const isPhone = useIsPhone()
  // REQ-LIB-014: a click on a row plays it, as its Play button does; while selecting, or with Ctrl/⌘/Shift, it
  // selects (REQ-LIB-008). Clicks on the row's own buttons and links do only their action.
  const onRowClick = (index: number, e: MouseEvent<HTMLLIElement>) => {
    const target = e.target as Element
    if (!e.currentTarget.contains(target) || target.closest('button, a, input, select, textarea, label')) return
    const modified = !isPhone && (e.ctrlKey || e.metaKey || e.shiftKey)
    if (!selecting && !modified) {
      // The second click of a double-click would pause the song the first one started.
      if (e.detail <= 1) playRow(index)
      return
    }
    if (!selecting) {
      setSelecting(true)
      anchor.current = null
    }
    toggleSelected(index, e.shiftKey)
  }
  // REQ-LIB-009: the right-click menu, at the pointer, of the clicked row or of the selection it is part of.
  const [context, setContext] = useState<{ songId: string; at: MenuPoint; songs: SongRecord[] } | null>(null)
  const contextRow = useRef<HTMLElement | null>(null)
  const onRowContextMenu = (index: number, e: MouseEvent<HTMLLIElement>) => {
    const song = sorted[index]!
    if (isPlaceholder(song)) return
    const at = contextMenuPoint(e)
    if (!at) return
    contextRow.current = e.currentTarget
    const ofSelection = selecting && selected.has(song.id) && selectedSongs.length > 1
    setContext({ songId: song.id, at, songs: ofSelection ? selectedSongs : [song] })
  }

  // Escape ends selection, unless something else (a menu, a popup, a dialog, a text field) takes it.
  useEffect(() => {
    if (!selecting) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return
      if ((e.target as Element | null)?.closest?.('input:not([type="checkbox"]), textarea, select, [contenteditable="true"]')) return
      setSelected(new Set())
      anchor.current = null
      setSelecting(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selecting])

  const virtualListRef = useRef<HTMLUListElement>(null)
  // REQ-UI-022: the page scrolls as a whole; a virtual list follows the main area's scroll, from where it starts.
  const page = usePageScroll(virtualListRef)
  const { density, remPx } = useDisplayMetrics()
  const { rowHeight, coverSize } = songRowMetrics(density, remPx)
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual returns fresh functions each render
  const virtualizer = useVirtualizer({
    count: virtual ? sorted.length : 0,
    getScrollElement: () => page.element,
    estimateSize: () => rowHeight,
    overscan: 10,
    scrollMargin: page.margin,
  })
  // A new row height (REQ-UI-006): re-measure, and keep the row that was at the top of the list (just below the
  // top bar, REQ-UI-022) there. That row is noted as the user scrolls, in rows: by the time the row height changes,
  // the headers above the list and the top bar have changed size too.
  const shownRowHeight = useRef(rowHeight)
  const topRow = useRef(0)
  const scroller = page.element
  useEffect(() => {
    if (!scroller || !virtual) return
    const note = () => {
      const list = virtualListRef.current
      if (list) topRow.current = (scroller.scrollTop + visibleTopOf(scroller) - offsetInPage(list, scroller)) / shownRowHeight.current
    }
    note()
    scroller.addEventListener('scroll', note, { passive: true })
    return () => scroller.removeEventListener('scroll', note)
  }, [scroller, virtual])
  useLayoutEffect(() => {
    if (shownRowHeight.current === rowHeight) return
    shownRowHeight.current = rowHeight
    const list = virtualListRef.current
    if (!scroller || !list) return
    // The list gets its new height on the next render; set it now so the new offset isn't clamped.
    list.style.height = `${sorted.length * rowHeight}px`
    virtualizer.measure()
    if (topRow.current > 0) {
      scroller.scrollTop = offsetInPage(list, scroller) + topRow.current * rowHeight - visibleTopOf(scroller)
    }
  }, [virtualizer, rowHeight, scroller, sorted.length])
  // A new search starts the page at the top.
  const shownFilter = useRef(filter)
  useLayoutEffect(() => {
    if (shownFilter.current === filter) return
    shownFilter.current = filter
    if (page.element) page.element.scrollTop = 0
  }, [filter, page.element])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  // Dragging reorders the given order, so it's offered only while the list shows it.
  const draggable = onMove !== undefined && sort === null
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!onMove || !over || active.id === over.id) return
    onMove(sortedIds.indexOf(String(active.id)), sortedIds.indexOf(String(over.id)))
  }

  const renderRow = (index: number, style?: CSSProperties) => {
    const song = sorted[index]!
    const props: SongRowProps = {
      song,
      columns,
      trackNumbers,
      current: song.id === currentId,
      unavailable: isPlaceholder(song) || isUnavailable(song),
      selection: selecting ? { selected: selected.has(song.id), onToggle: (range) => toggleSelected(index, range) } : undefined,
      onPlay: () => onPlay(sortedIds, index),
      onClick: (e) => onRowClick(index, e),
      onContextMenu: (e) => onRowContextMenu(index, e),
      menuOpen: context?.songId === song.id,
      actions: rowActions(song),
      coverSize,
      style: { ...style, height: rowHeight },
    }
    if (draggable) return <SortableSongRow key={song.id} {...props} />
    return <SongRow key={song.id} {...props} dragHandle={onMove ? null : undefined} />
  }

  // REQ-LIB-013: the column left of the cover is always there, so turning selection on only shows its checkboxes
  // there; it holds the track number on album pages and is empty otherwise.
  const leading = [...(onMove ? ['1.5rem'] : []), '2.25rem']
  const table = (
    <div className={selecting ? 'song-table selecting' : 'song-table'} style={songTableStyle(leading, columns)}>
      <div className="song-row song-header" role="presentation">
        {onMove && <span className="col-drag" />}
        <span className="col-lead">{trackNumbers ? '#' : ''}</span>
        <SortButton className="col-title" label="Title" sortKey="title" sort={sort} onSort={toggleSort} />
        {columns.map((c) =>
          c.sortKey ? (
            <SortButton key={c.key} className={columnClass(c)} label={c.label} sortKey={c.sortKey} sort={sort} onSort={toggleSort} />
          ) : (
            <span key={c.key} className={columnClass(c)}>
              {c.label}
            </span>
          ),
        )}
        <SortButton
          className="col-duration"
          label="Duration"
          icon={<ClockIcon size={16} />}
          sortKey="duration"
          sort={sort}
          onSort={toggleSort}
        />
        <span />
      </div>
      {virtual ? (
        <ul aria-label={label} className="song-list" ref={virtualListRef} style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer
            .getVirtualItems()
            .map((item) => renderRow(item.index, { transform: `translateY(${item.start - page.margin}px)` }))}
        </ul>
      ) : (
        <ol aria-label={label} className="track-list">
          {sorted.map((_, index) => renderRow(index))}
        </ol>
      )}
    </div>
  )

  const selectionControls = songs.length > 0 && (
    <>
      <button type="button" className="text-button select-button" aria-pressed={selecting} onClick={toggleSelecting}>
        <CheckIcon size={16} />
        {selecting ? 'Done' : 'Select'}
      </button>
      {/* REQ-LIB-010: every action as soon as selection is on, disabled until a song is selected. */}
      {selecting && (
        <div className="selection-bar" role="toolbar" aria-label="Selected songs">
          <span className="selection-count" aria-live="polite">
            {selectedSongs.length.toLocaleString()} selected
          </span>
          <AddToPlaylistMenu songIds={selectedSongs.map((s) => s.id)} label="Add to playlist" variant="button" />
          <button
            type="button"
            className="text-button"
            aria-label="Edit tags"
            title="Edit tags"
            disabled={selectedSongs.length === 0}
            onClick={() => void openBatchTagEditor(selectedSongs)}
          >
            <EditIcon size={16} />
            <span className="button-label">Edit tags</span>
          </button>
          <button
            type="button"
            className="text-button"
            aria-label="Clear selection"
            title="Clear selection"
            disabled={selectedSongs.length === 0}
            onClick={() => setSelected(new Set())}
          >
            <CloseIcon size={16} />
            <span className="button-label">Clear selection</span>
          </button>
        </div>
      )}
    </>
  )

  return (
    <>
      {toolbar !== undefined
        ? toolbar && createPortal(selectionControls, toolbar)
        : (summary !== undefined || songs.length > 0) && (
            <div className="song-summary">
              {summary}
              {selectionControls}
            </div>
          )}

      {children}

      {context && (
        <ActionMenu
          key={`${context.at.x},${context.at.y}`}
          anchor={contextRow}
          at={context.at}
          label={context.songs.length > 1 ? `Options for ${context.songs.length} selected songs` : `Options for ${context.songs[0]!.title}`}
          actions={songActions(context.songs)}
          songIds={context.songs.map((s) => s.id)}
          songTitle={context.songs.length === 1 ? context.songs[0]!.title : undefined}
          onClose={() => setContext(null)}
        />
      )}

      {songs.length === 0 ? (
        empty
      ) : onMove ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={sortedIds} strategy={verticalListSortingStrategy}>
            {table}
          </SortableContext>
        </DndContext>
      ) : (
        table
      )}
    </>
  )
}

/** A column header that sorts the list; one with an icon shows the icon instead of its label, which becomes its tooltip. */
function SortButton({
  className,
  label,
  icon,
  sortKey,
  sort,
  onSort,
}: {
  className: string
  label: string
  icon?: ReactNode
  sortKey: SortKey
  sort: SongSort | null
  onSort: (key: SortKey) => void
}) {
  const active = sort?.key === sortKey
  return (
    <button
      type="button"
      className={className}
      aria-label={`Sort by ${label.toLowerCase()}`}
      aria-pressed={active}
      title={icon ? label : undefined}
      onClick={() => onSort(sortKey)}
    >
      {icon ?? label}
      {active && <span aria-hidden="true">{sort.descending ? ' ↓' : ' ↑'}</span>}
    </button>
  )
}

interface SongRowProps {
  song: ListSong
  columns: readonly TrackColumn[]
  trackNumbers: boolean
  current: boolean
  unavailable: boolean
  /** Set in selection mode: a checkbox in the column left of the cover (the track number's place). */
  selection?: { selected: boolean; onToggle: (range: boolean) => void }
  onPlay: () => void
  /** A click on the row: playing it (REQ-LIB-014), or selecting it (REQ-LIB-008). */
  onClick?: (e: MouseEvent<HTMLLIElement>) => void
  /** A right-click on the row (REQ-LIB-009: its menu). */
  onContextMenu?: (e: MouseEvent<HTMLLIElement>) => void
  /** Its right-click menu is open: the row keeps its hover look. */
  menuOpen?: boolean
  actions: ReactNode
  /** Cover size in px. */
  coverSize: number
  style?: CSSProperties
  /** The drag handle cell of a reorderable list: the handle, or null while the list is sorted. */
  dragHandle?: ReactNode
  rowRef?: Ref<HTMLLIElement>
  dragging?: boolean
}

function SortableSongRow(props: SongRowProps) {
  const { listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: props.song.id,
  })
  const title = isPlaceholder(props.song) ? fileNameOf(props.song.id) : props.song.title
  return (
    <SongRow
      {...props}
      rowRef={setNodeRef}
      style={{ ...props.style, transform: CSS.Translate.toString(transform), transition }}
      dragging={isDragging}
      dragHandle={
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="icon-button drag-handle"
          aria-label={`Reorder ${title}`}
          tabIndex={-1}
          {...listeners}
        >
          <DragIcon size={16} />
        </button>
      }
    />
  )
}

function SongRow({
  song,
  columns,
  trackNumbers,
  current,
  unavailable,
  selection,
  onPlay,
  onClick,
  onContextMenu,
  menuOpen,
  actions,
  coverSize,
  style,
  dragHandle,
  rowRef,
  dragging,
}: SongRowProps) {
  const record = isPlaceholder(song) ? undefined : song
  const missing = isPlaceholder(song) && song.placeholder === 'missing'
  const title = record?.title ?? fileNameOf(song.id)
  const classes = ['song-row', current && 'current', unavailable && 'unavailable', selection?.selected && 'selected', menuOpen && 'menu-open']
  if (dragHandle !== undefined) classes.push('reorderable-row', dragging && 'dragging')

  return (
    <li
      ref={rowRef}
      className={classes.filter(Boolean).join(' ')}
      style={style}
      aria-current={current ? 'true' : undefined}
      onClick={onClick}
      onContextMenu={onContextMenu}
      // While selecting, a click selects (REQ-LIB-008), so a double-click plays: its two clicks undo each other.
      onDoubleClick={selection && !missing ? onPlay : undefined}
      // Shift+click selects a range of rows, not their text.
      onMouseDown={(e) => {
        if (e.shiftKey && !(e.target as Element).closest('input, textarea')) e.preventDefault()
      }}
      title={missing ? 'No longer in your library' : unavailable ? 'Its folder needs access — play to restore it' : undefined}
    >
      {dragHandle !== undefined && <span className="song-select col-drag">{dragHandle}</span>}
      {selection ? (
        <span className="song-select col-lead">
          {record && (
            <input
              type="checkbox"
              aria-label={`Select ${title}`}
              checked={selection.selected}
              // Handled on click, which carries the Shift key; onChange alone can't tell a range.
              onChange={() => {}}
              onClick={(e) => selection.onToggle(e.shiftKey)}
              onDoubleClick={(e) => e.stopPropagation()}
            />
          )}
        </span>
      ) : (
        <span className="col-lead track-number muted" aria-hidden="true">
          {trackNumbers ? (record?.track ?? '') : ''}
        </span>
      )}
      <span className="col-title">
        {/* REQ-LIB-013: Play / Pause over the cover. */}
        <span className="song-cover">
          <Cover coverId={record?.coverId} size={coverSize} />
          <PlayButton title={title} current={current} unavailable={unavailable && !missing} disabled={missing} onPlay={onPlay} />
        </span>
        <span className="song-text">
          <span className="song-title">{title}</span>
          {record ? (
            // Artist pages group by the artist tag, one page per artist it names (REQ-LIB-006, REQ-LIB-011).
            <span className="song-artist artist-links muted">
              <ArtistLinks names={songArtists(record)} />
            </span>
          ) : (
            <span className="song-artist muted">{missing ? 'Not in your library' : ''}</span>
          )}
        </span>
      </span>
      {columns.map((c) => (
        <span key={c.key} className={columnClass(c)}>
          {record && c.render(record)}
        </span>
      ))}
      <span className="col-duration muted">{formatDuration(record?.duration)}</span>
      {actions}
      {unavailable && <span className="visually-hidden">{missing ? '(not in your library)' : '(needs access)'}</span>}
    </li>
  )
}

/**
 * A row's play button, over its cover: shown on hover or keyboard focus (a lock, always shown, when its folder needs
 * access). While the row's song plays it shows an equalizer, and a pause button on hover; once paused it hides
 * again, and playing it resumes the song instead of restarting it.
 *
 * @requirement REQ-PLAY-001
 * @requirement REQ-LIB-013
 * @see docs/srs/03-playback.md
 * @see docs/srs/02-library.md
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

/**
 * Row actions shared by the song lists: favorite toggle and the "More options" menu (play next, add to queue,
 * add to playlist, edit tags).
 *
 * @requirement REQ-FAV-001
 * @requirement REQ-LIB-004
 * @see docs/srs/04-favorites.md
 * @see docs/srs/02-library.md
 */
export function SongActions({ song }: { song: SongRecord }) {
  return (
    <span className="song-actions">
      <FavoriteButton songId={song.id} title={song.title} />
      <SongMenu song={song} />
    </span>
  )
}
