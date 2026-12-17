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
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { useStore } from 'zustand'
import { useIsPhone } from '../../app/phone'
import type { SongRecord } from '../../db/schema'
import { Cover } from '../../ui/Cover'
import { Dialog } from '../../ui/Dialog'
import { formatDuration } from '../../ui/format'
import { CheckIcon, CloseIcon, DragIcon, LoopIcon, MoonIcon, NextIcon, PauseIcon, PlayIcon, PlayNextIcon, PreviousIcon, QueueIcon, ShuffleIcon, SpeedIcon, VolumeIcon } from '../../ui/icons'
import { contextMenuPoint, type MenuPoint } from '../../ui/contextMenu'
import { PopupMenu } from '../../ui/Menu'
import { showToast } from '../../ui/toastStore'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { SoundButton } from '../audio/SoundButton'
import { LyricsButton, LyricsPanel } from '../lyrics/LyricsPanel'
import { ActionMenu, type MenuAction } from '../song-list/ActionMenu'
import { NowPlayingButton, NowPlayingPanel } from '../now-playing/NowPlayingPanel'
import { toggleNowPlaying } from '../now-playing/store'
import { MoodVisualizer } from '../visualizer/MoodVisualizer'
import { Visualizer } from '../visualizer/Visualizer'
import { libraryStore } from '../library/store'
import { handlePlayerKey } from './keyboard'
import { currentSongDuration, playerStore, useCurrentSong, usePlayer } from './player'
import { PLAYBACK_SPEEDS, SLEEP_MINUTES, type LoopMode, type SleepChoice } from './store'

const LOOP_LABELS: Record<LoopMode, string> = { off: 'Loop: off', all: 'Loop: list', one: 'Loop: one song' }

/**
 * Always-visible player: now playing (with its favorite toggle), transport controls (with shuffle and loop),
 * seek bar, speed, sleep timer, queue, volume.
 *
 * In phone-sized windows (REQ-UI-012) it is a compact bar — cover, title and artist, Play/Pause — that opens
 * the same controls in a full-screen sheet.
 *
 * @requirement REQ-PLAY-001
 * @requirement REQ-PLAY-002
 * @requirement REQ-PLAY-003
 * @requirement REQ-PLAY-004
 * @requirement REQ-PLAY-010
 * @requirement REQ-PLAY-011
 * @requirement REQ-PLAY-012
 * @requirement REQ-PLAY-013
 * @requirement REQ-FAV-001
 * @requirement REQ-UI-012
 * @requirement REQ-LYR-001
 * @requirement REQ-UI-013
 * @requirement REQ-AUD-003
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
  const [sheetOpen, setSheetOpen] = useState(false)
  const sheetShown = phone && sheetOpen
  useCloseOnBack(sheetShown, () => setSheetOpen(false))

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
        <CompactPlayer song={song} sheetOpen={sheetShown} onOpen={() => setSheetOpen(true)} />
      ) : (
        <>
          <div className="now-playing">
            {song ? (
              <>
                {/* REQ-UI-018: the cover opens the Now playing panel. */}
                <button
                  type="button"
                  className="now-playing-cover-button"
                  aria-label="Show now playing"
                  title="Now playing"
                  onClick={() => toggleNowPlaying(true)}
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
            {/* REQ-UI-009 */}
            <Visualizer />
            <SpeedControl />
            <SleepTimerControl />
            <SoundButton />
            <NowPlayingButton />
            <LyricsButton />
            <QueueButton />
            <VolumeControl />
          </div>
        </>
      )}

      {sheetShown && <PlayerSheet song={song} onClose={() => setSheetOpen(false)} />}
      <QueuePanel open={queueOpen} />
      <LyricsPanel />
      {!phone && <NowPlayingPanel />}
      {/* REQ-UI-013 */}
      <MoodVisualizer />
    </footer>
  )
}

/**
 * Shuffle, Previous, Play/Pause, Next, Loop. The on/off buttons here and in the bar (Shuffle, Loop, Queue, Lyrics,
 * Sound, Speed, Sleep timer) carry the `toggle` class: muted while off, accent and a dot while on.
 *
 * @requirement REQ-UI-015
 * @see docs/srs/07-ui.md
 */
function TransportButtons() {
  const index = usePlayer((s) => s.index)
  const queueLength = usePlayer((s) => s.queue.length)
  const shuffle = usePlayer((s) => s.shuffle)
  const loop = usePlayer((s) => s.loop)
  const player = playerStore.getState()
  const hasSong = index >= 0

  return (
    <div className="transport-buttons">
      <button
        type="button"
        className="icon-button toggle"
        aria-label="Shuffle"
        title="Shuffle"
        aria-pressed={shuffle}
        onClick={() => player.toggleShuffle()}
      >
        <ShuffleIcon size={18} />
      </button>
      <button type="button" className="icon-button" aria-label="Previous" disabled={!hasSong} onClick={() => void player.previous()}>
        <PreviousIcon />
      </button>
      <PlayPauseButton />
      <button
        type="button"
        className="icon-button"
        aria-label="Next"
        disabled={!hasSong || (index >= queueLength - 1 && loop !== 'all')}
        onClick={() => void player.next()}
      >
        <NextIcon />
      </button>
      <button
        type="button"
        className={loop === 'off' ? 'icon-button toggle' : 'icon-button toggle is-active'}
        aria-label={LOOP_LABELS[loop]}
        title={LOOP_LABELS[loop]}
        onClick={() => player.cycleLoop()}
      >
        <LoopIcon size={18} one={loop === 'one'} />
      </button>
    </div>
  )
}

function PlayPauseButton() {
  const status = usePlayer((s) => s.status)
  const hasSong = usePlayer((s) => s.index >= 0)
  return (
    <button
      type="button"
      className="icon-button play-button"
      aria-label={status === 'playing' ? 'Pause' : 'Play'}
      disabled={!hasSong || status === 'loading'}
      onClick={() => playerStore.getState().togglePlay()}
    >
      {status === 'playing' ? <PauseIcon size={22} /> : <PlayIcon size={22} />}
    </button>
  )
}

/** Elapsed time, seek slider, duration. */
function SeekBar() {
  const song = useCurrentSong()
  const currentTime = usePlayer((s) => s.currentTime)
  const playerDuration = usePlayer((s) => s.duration)
  const hasSong = usePlayer((s) => s.index >= 0)
  const duration = playerDuration || song?.duration || 0

  return (
    <div className="seek">
      <span className="time" data-testid="elapsed">
        {formatDuration(hasSong ? currentTime : undefined)}
      </span>
      <input
        type="range"
        aria-label="Seek"
        min={0}
        max={duration || 1}
        step={0.1}
        value={Math.min(currentTime, duration || 1)}
        disabled={!hasSong || !duration}
        onChange={(e) => playerStore.getState().seek(Number(e.currentTarget.value))}
      />
      <span className="time" data-testid="duration">
        {formatDuration(hasSong ? duration : undefined)}
      </span>
    </div>
  )
}

/** Opens or closes the queue panel; `onToggle` runs after (the phone sheet closes to show the panel). */
function QueueButton({ onToggle }: { onToggle?: () => void }) {
  const queueOpen = usePlayer((s) => s.queueOpen)
  const queueLength = usePlayer((s) => s.queue.length)
  return (
    <button
      type="button"
      className="icon-button toggle"
      aria-label="Queue"
      aria-pressed={queueOpen}
      disabled={queueLength === 0}
      onClick={() => {
        playerStore.getState().toggleQueue()
        onToggle?.()
      }}
    >
      <QueueIcon />
    </button>
  )
}

function VolumeControl() {
  const volume = usePlayer((s) => s.volume)
  return (
    <>
      <VolumeIcon />
      <input
        type="range"
        aria-label="Volume"
        min={0}
        max={1}
        step={0.01}
        value={volume}
        onChange={(e) => playerStore.getState().setVolume(Number(e.currentTarget.value))}
      />
    </>
  )
}

/**
 * The phone player bar: a button with the cover, title and artist that opens the player sheet, Play/Pause,
 * and a thin progress line.
 *
 * @requirement REQ-UI-012
 * @see docs/srs/07-ui.md
 */
function CompactPlayer({ song, sheetOpen, onOpen }: { song?: SongRecord; sheetOpen: boolean; onOpen: () => void }) {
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
        aria-expanded={sheetOpen}
        onClick={onOpen}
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
 * The full player of phone-sized windows, over the whole screen: cover, song with its favorite toggle, seek
 * bar, transport, speed, sleep timer, queue and volume. Closed by its × button, Escape or the back button.
 *
 * @requirement REQ-UI-012
 * @see docs/srs/07-ui.md
 */
function PlayerSheet({ song, onClose }: { song?: SongRecord; onClose: () => void }) {
  return (
    <Dialog title="Now playing" className="player-sheet" dismissible onClose={onClose}>
      <div className="sheet-cover">
        <Cover coverId={song?.coverId} size={320} />
      </div>
      <div className="sheet-song">
        <span className="sheet-text">
          <span className="sheet-title">{song?.title ?? 'Nothing playing'}</span>
          <span className="muted">{song?.artist}</span>
        </span>
        {song && <FavoriteButton songId={song.id} title={song.title} />}
      </div>
      <SeekBar />
      <TransportButtons />
      <div className="sheet-extras">
        <SpeedControl />
        <SleepTimerControl />
        <SoundButton />
        <LyricsButton onToggle={onClose} />
        <QueueButton onToggle={onClose} />
      </div>
      <div className="sheet-volume">
        <VolumeControl />
      </div>
    </Dialog>
  )
}

/**
 * While `open`, the browser's back button (an extra history entry) calls `close`; closing otherwise takes
 * that entry away again.
 */
function useCloseOnBack(open: boolean, close: () => void) {
  const closeRef = useRef(close)
  useEffect(() => {
    closeRef.current = close
  })
  useEffect(() => {
    if (!open) return
    history.pushState({ playerSheet: true }, '')
    const onPopState = () => closeRef.current()
    window.addEventListener('popstate', onPopState)
    return () => {
      window.removeEventListener('popstate', onPopState)
      if ((history.state as { playerSheet?: boolean } | null)?.playerSheet) history.back()
    }
  }, [open])
}

/**
 * Meter button, with the current speed in its tooltip and a menu of the speeds to choose from.
 *
 * @requirement REQ-PLAY-012
 * @requirement REQ-AUD-002
 * @see docs/srs/03-playback.md
 * @see docs/srs/09-audio.md
 */
function SpeedControl() {
  const speed = usePlayer((s) => s.speed)
  const override = usePlayer((s) => s.speedOverride)
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  // REQ-AUD-002: Slowed + reverb and Nightcore set the speed while they are on.
  const label = override === null ? `Playback speed: ${speed}x` : `Playback speed: ${override}x, set by the sound effect`

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={(override ?? speed) === 1 ? 'icon-button toggle' : 'icon-button toggle is-active'}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        disabled={override !== null}
        onClick={() => setOpen(!open)}
      >
        <SpeedIcon />
      </button>
      {open && (
        <PopupMenu anchor={buttonRef} label="Playback speed" onClose={() => setOpen(false)}>
          {PLAYBACK_SPEEDS.map((option) => (
            <button
              key={option}
              type="button"
              role="menuitemradio"
              aria-checked={option === speed}
              onClick={() => {
                setOpen(false)
                playerStore.getState().setSpeed(option)
              }}
            >
              <span>{option}x</span>
              {option === speed && <CheckIcon size={16} />}
            </button>
          ))}
        </PopupMenu>
      )}
    </>
  )
}

/**
 * Moon button, with the time left in its tooltip and a menu of the times to choose from.
 *
 * @requirement REQ-PLAY-013
 * @see docs/srs/03-playback.md
 */
function SleepTimerControl() {
  const sleepTimer = usePlayer((s) => s.sleepTimer)
  const secondsLeft = usePlayer((s) => s.sleepSecondsLeft)
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const choose = (choice: SleepChoice | null) => {
    setOpen(false)
    playerStore.getState().setSleepTimer(choice)
  }
  let label = 'Sleep timer: off'
  if (sleepTimer === 'song') label = 'Sleep timer: after this song'
  else if (sleepTimer !== null) label = `Sleep timer: ${formatDuration(secondsLeft)} left`
  const options: { choice: SleepChoice; text: string }[] = [
    ...SLEEP_MINUTES.map((minutes) => ({ choice: minutes, text: `${minutes} minutes` })),
    { choice: 'song', text: 'After this song' },
  ]

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={sleepTimer === null ? 'icon-button toggle' : 'icon-button toggle is-active'}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        onClick={() => setOpen(!open)}
      >
        <MoonIcon />
      </button>
      {open && (
        <PopupMenu anchor={buttonRef} label="Sleep timer" onClose={() => setOpen(false)}>
          {options.map(({ choice, text }) => (
            <button key={choice} type="button" role="menuitemradio" aria-checked={choice === sleepTimer} onClick={() => choose(choice)}>
              <span>{text}</span>
              {choice === sleepTimer && <CheckIcon size={16} />}
            </button>
          ))}
          {sleepTimer !== null && (
            <>
              <div className="menu-separator" role="separator" />
              <button type="button" role="menuitem" className="menu-centered" onClick={() => choose(null)}>
                Turn off timer
              </button>
            </>
          )}
        </PopupMenu>
      )}
    </>
  )
}

/**
 * Full-height panel that slides in from the right. It stays mounted so it can slide out again; closed, CSS hides it.
 * Each entry shows its cover, can be dragged to a new place, and removed.
 *
 * @requirement REQ-PLAY-002
 * @requirement REQ-PLAY-007
 * @requirement REQ-PLAY-008
 * @see docs/srs/03-playback.md
 */
/**
 * The queue panel: the queue split under Played, Now playing and Next (an empty part is left out), opened scrolled to
 * Now playing. Songs added with Play next or Add to queue carry an "Added" label until they play. Entries are dragged
 * to reorder them across the parts.
 *
 * @requirement REQ-PLAY-002
 * @requirement REQ-PLAY-007
 * @requirement REQ-PLAY-015
 * @see docs/srs/03-playback.md
 */
function QueuePanel({ open }: { open: boolean }) {
  const queue = usePlayer((s) => s.queue)
  const index = usePlayer((s) => s.index)
  const added = usePlayer((s) => s.added)
  const listRef = useRef<HTMLOListElement>(null)
  const nowPlayingRef = useRef<HTMLLIElement>(null)
  // Opened scrolled so that Now playing is at the top.
  useLayoutEffect(() => {
    const list = listRef.current
    const heading = nowPlayingRef.current
    if (!open || !list || !heading) return
    list.scrollTop += heading.getBoundingClientRect().top - list.getBoundingClientRect().top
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
              <Fragment key={ids[i]}>
                {i === 0 && index > 0 && <QueueHeading>Played</QueueHeading>}
                {i === index && <QueueHeading headingRef={nowPlayingRef}>Now playing</QueueHeading>}
                {i === index + 1 && <QueueHeading>Next</QueueHeading>}
                <QueueEntry
                  id={ids[i]!}
                  position={i}
                  song={songById.get(id)}
                  current={i === index}
                  played={i < index}
                  added={added[i] === true}
                />
              </Fragment>
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </aside>
  )
}

const entryId = (position: number) => `queue-${position}`

/** A heading between the queue's entries: not an entry itself, so it isn't counted or dragged. */
function QueueHeading({ children, headingRef }: { children: string; headingRef?: Ref<HTMLLIElement> }) {
  return (
    <li ref={headingRef} role="presentation" className="queue-heading">
      <h3>{children}</h3>
    </li>
  )
}

/**
 * One song of the queue panel. Right-clicking it opens a menu with Play next (moves it right after the current song),
 * Remove from queue and Add to playlist.
 *
 * @requirement REQ-PLAY-007
 * @requirement REQ-PLAY-008
 * @requirement REQ-LIB-009
 * @see docs/srs/03-playback.md
 * @see docs/srs/02-library.md
 */
function QueueEntry({
  id,
  position,
  song,
  current,
  played,
  added,
}: {
  id: string
  position: number
  song?: SongRecord
  current: boolean
  /** Before the current song (REQ-PLAY-015): muted. */
  played: boolean
  /** Added with Play next or Add to queue, not played yet (REQ-PLAY-015). */
  added: boolean
}) {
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
  const classes = ['queue-entry', played && 'played', isDragging && 'dragging', menuAt && 'menu-open'].filter(Boolean).join(' ')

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
      <button type="button" className="queue-song" onClick={() => void playerStore.getState().jumpTo(position)}>
        <Cover coverId={song?.coverId} size={40} />
        <span className="queue-text">
          <span className="queue-title">{title}</span>
          <span className="queue-meta muted">
            {added && <span className="queue-added">Added</span>}
            {song?.artist}
          </span>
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
