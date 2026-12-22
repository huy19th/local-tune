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
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { useIsPhone } from '../../app/phone'
import type { SongRecord } from '../../db/schema'
import { Cover } from '../../ui/Cover'
import { EqualizerIcon } from '../../ui/EqualizerIcon'
import { CloseIcon, DragIcon, PauseIcon, PlayIcon, PlayNextIcon } from '../../ui/icons'
import { contextMenuPoint, type MenuPoint } from '../../ui/contextMenu'
import { showToast } from '../../ui/toastStore'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { openFullPlayer, useFullPlayer } from '../full-player/store'
import { LyricsPanel } from '../lyrics/LyricsPanel'
import { ActionMenu, type MenuAction } from '../song-list/ActionMenu'
import { libraryStore } from '../library/store'
import { PlayerExtras, PlayPauseButton, SeekBar, TransportButtons, VolumeControl } from './controls'
import { handlePlayerKey } from './keyboard'
import { currentSongDuration, playerStore, useCurrentSong, usePlayer } from './player'

/**
 * Always-visible player: the playing song (its cover opens the full-screen player, REQ-UI-026; with its favorite
 * toggle), transport controls (with shuffle and loop), seek bar, the extra buttons chosen in Settings (REQ-UI-025),
 * queue and volume.
 *
 * In phone-sized windows (REQ-UI-012) it is a compact bar — cover, title and artist, Play/Pause — that opens
 * the full-screen player.
 *
 * @requirement REQ-PLAY-001
 * @requirement REQ-PLAY-002
 * @requirement REQ-PLAY-003
 * @requirement REQ-PLAY-004
 * @requirement REQ-PLAY-010
 * @requirement REQ-PLAY-011
 * @requirement REQ-FAV-001
 * @requirement REQ-UI-012
 * @requirement REQ-UI-025
 * @requirement REQ-UI-026
 * @requirement REQ-LYR-001
 * @see docs/srs/03-playback.md
 * @see docs/srs/07-ui.md
 * @see docs/srs/08-lyrics.md
 */
export function PlayerBar() {
  const song = useCurrentSong()
  const queueOpen = usePlayer((s) => s.queueOpen)
  const error = usePlayer((s) => s.error)
  const player = playerStore.getState()
  const phone = useIsPhone()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => handlePlayerKey(e, playerStore.getState(), currentSongDuration())
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <footer className={phone ? 'player-bar player-compact' : 'player-bar'} aria-label="Player">
      {error && (
        <div className="player-error" role="alert">
          <span>{error}</span>
          <button type="button" aria-label="Dismiss" onClick={() => player.dismissError()}>
            ×
          </button>
        </div>
      )}

      {phone ? (
        <CompactPlayer song={song} />
      ) : (
        <>
          <div className="now-playing">
            {song ? (
              <>
                {/* REQ-UI-026: the cover opens the full-screen player. */}
                <button
                  type="button"
                  className="now-playing-cover-button"
                  aria-label="Open full-screen player"
                  aria-haspopup="dialog"
                  title="Full-screen player"
                  onClick={() => openFullPlayer()}
                >
                  <Cover coverId={song.coverId} size={48} />
                </button>
                <span className="now-playing-text">
                  <span className="now-playing-title" data-testid="now-playing-title">
                    {song.title}
                  </span>
                  <span className="muted">{song.artist}</span>
                </span>
                <FavoriteButton songId={song.id} title={song.title} />
              </>
            ) : (
              <span className="muted">Nothing playing</span>
            )}
          </div>

          <div className="transport">
            <TransportButtons />
            <SeekBar />
          </div>

          <div className="player-extras">
            <PlayerExtras />
            <VolumeControl />
          </div>
        </>
      )}

      <QueuePanel open={queueOpen} />
      <LyricsPanel />
    </footer>
  )
}

/**
 * The phone player bar: a button with the cover, title and artist that opens the full-screen player (REQ-UI-026),
 * Play/Pause, and a thin progress line.
 *
 * @requirement REQ-UI-012
 * @requirement REQ-UI-026
 * @see docs/srs/07-ui.md
 */
function CompactPlayer({ song }: { song?: SongRecord }) {
  const fullPlayerOpen = useFullPlayer((s) => s.open)
  const textId = useId()
  const currentTime = usePlayer((s) => s.currentTime)
  const duration = usePlayer((s) => s.duration) || song?.duration || 0
  const progress = song && duration ? Math.min(100, (currentTime / duration) * 100) : 0

  return (
    <>
      <button
        type="button"
        className="compact-open"
        aria-label="Open player"
        aria-describedby={textId}
        aria-haspopup="dialog"
        aria-expanded={fullPlayerOpen}
        onClick={() => openFullPlayer()}
      >
        <Cover coverId={song?.coverId} size={44} />
        <span className="now-playing-text" id={textId}>
          {song ? (
            <>
              <span className="now-playing-title" data-testid="now-playing-title">
                {song.title}
              </span>
              <span className="muted">{song.artist}</span>
            </>
          ) : (
            <span className="muted">Nothing playing</span>
          )}
        </span>
      </button>
      <PlayPauseButton />
      <span className="compact-progress" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </span>
    </>
  )
}


/**
 * The queue panel: one list in play order, the playing song highlighted, opened scrolled so the playing song is
 * near the top. Full height, it slides in from the right and stays mounted so it can slide out again (closed, CSS
 * hides it). Each entry shows its cover, can be dragged to a new place, and removed.
 *
 * @requirement REQ-PLAY-002
 * @requirement REQ-PLAY-007
 * @requirement REQ-PLAY-008
 * @requirement REQ-PLAY-016
 * @see docs/srs/03-playback.md
 */
function QueuePanel({ open }: { open: boolean }) {
  const queue = usePlayer((s) => s.queue)
  const index = usePlayer((s) => s.index)
  const listRef = useRef<HTMLOListElement>(null)
  // Opened scrolled so that the playing song is near the top, the song before it still in view (REQ-PLAY-016).
  useLayoutEffect(() => {
    const list = listRef.current
    const current = list?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!open || !list || !current) return
    const above = (current.previousElementSibling as HTMLElement | null)?.offsetHeight ?? 0
    list.scrollTop += current.getBoundingClientRect().top - list.getBoundingClientRect().top - above
  }, [open])
  const songById = useStore(libraryStore, (s) => s.songById)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))

  // A song can be queued more than once, so entries are identified by position.
  const ids = queue.map((_, i) => entryId(i))
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    playerStore.getState().moveInQueue(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
  }

  return (
    <aside className={open ? 'queue-panel is-open' : 'queue-panel'} aria-label="Queue">
      <div className="queue-header">
        <h2>Queue</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Close queue"
          title="Close queue"
          onClick={() => playerStore.getState().toggleQueue()}
        >
          <CloseIcon size={20} />
        </button>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ol ref={listRef}>
            {queue.map((id, i) => (
              <QueueEntry key={ids[i]} id={ids[i]!} position={i} song={songById.get(id)} current={i === index} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </aside>
  )
}

const entryId = (position: number) => `queue-${position}`

/**
 * One song of the queue panel. Its cover turns into a Play icon on hover (a click plays it); the playing song shows
 * the equalizer there, and Pause on hover (a click pauses it). Right-clicking it opens a menu with Play next (moves it right after the current song),
 * Remove from queue and Add to playlist.
 *
 * @requirement REQ-PLAY-007
 * @requirement REQ-PLAY-008
 * @requirement REQ-LIB-009
 * @requirement REQ-PLAY-016
 * @see docs/srs/03-playback.md
 * @see docs/srs/02-library.md
 */
function QueueEntry({
  id,
  position,
  song,
  current,
}: {
  id: string
  position: number
  song?: SongRecord
  current: boolean
}) {
  const playing = usePlayer((s) => current && (s.status === 'playing' || s.status === 'loading'))
  const { listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  const title = song?.title ?? 'Unknown song'
  const [menuAt, setMenuAt] = useState<MenuPoint | null>(null)
  const entryRef = useRef<HTMLElement | null>(null)
  const actions: MenuAction[] = [
    {
      label: 'Play next',
      icon: <PlayNextIcon size={16} />,
      disabled: current,
      onSelect: () => {
        const { index, moveInQueue } = playerStore.getState()
        // Taken out first, so before the current song it goes to the current song's old place.
        moveInQueue(position, position < index ? index : index + 1)
        showToast(`“${title}” will play next.`)
      },
    },
    {
      label: 'Remove from queue',
      icon: <CloseIcon size={16} />,
      onSelect: () => playerStore.getState().removeFromQueue(position),
    },
    'add-to-playlist',
  ]
  const classes = ['queue-entry', isDragging && 'dragging', menuAt && 'menu-open'].filter(Boolean).join(' ')

  return (
    <li
      ref={setNodeRef}
      className={classes}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-current={current ? 'true' : undefined}
      onContextMenu={(e) => {
        if (!song) return
        const at = contextMenuPoint(e)
        if (!at) return
        entryRef.current = e.currentTarget
        setMenuAt(at)
      }}
    >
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
      <button
        type="button"
        className="queue-song"
        onClick={() => (current ? playerStore.getState().togglePlay() : void playerStore.getState().jumpTo(position))}
      >
        <span className={playing ? 'queue-cover is-playing' : 'queue-cover'}>
          <Cover coverId={song?.coverId} size={40} />
          <span className="queue-cover-icon" aria-hidden="true">
            {playing && <EqualizerIcon />}
            {playing ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
          </span>
        </span>
        <span className="queue-text">
          <span className="queue-title">{title}</span>
          <span className="queue-meta muted">{song?.artist}</span>
        </span>
      </button>
      <button
        type="button"
        className="icon-button queue-remove"
        aria-label={`Remove ${title} from queue`}
        title="Remove from queue"
        onClick={() => playerStore.getState().removeFromQueue(position)}
      >
        <CloseIcon size={18} />
      </button>
      {menuAt && song && (
        <ActionMenu
          key={`${menuAt.x},${menuAt.y}`}
          anchor={entryRef}
          at={menuAt}
          label={`Options for ${title}`}
          actions={actions}
          songIds={[song.id]}
          songTitle={song.title}
          onClose={() => setMenuAt(null)}
        />
      )}
    </li>
  )
}
