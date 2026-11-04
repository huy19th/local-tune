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
import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import type { SongRecord } from '../../db/schema'
import { Cover } from '../../ui/Cover'
import { formatDuration } from '../../ui/format'
import { CheckIcon, CloseIcon, DragIcon, LoopIcon, MoonIcon, NextIcon, PauseIcon, PlayIcon, PreviousIcon, QueueIcon, ShuffleIcon, SpeedIcon, VolumeIcon } from '../../ui/icons'
import { PopupMenu } from '../../ui/Menu'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { libraryStore } from '../library/store'
import { handlePlayerKey } from './keyboard'
import { currentSongDuration, playerStore, useCurrentSong, usePlayer } from './player'
import { PLAYBACK_SPEEDS, SLEEP_MINUTES, type LoopMode, type SleepChoice } from './store'

const LOOP_LABELS: Record<LoopMode, string> = { off: 'Loop: off', all: 'Loop: list', one: 'Loop: one song' }

/**
 * Always-visible player: now playing (with its favorite toggle), transport controls (with shuffle and loop),
 * seek bar, speed, sleep timer, queue, volume.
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
 * @see docs/srs/03-playback.md
 */
export function PlayerBar() {
  const song = useCurrentSong()
  const status = usePlayer((s) => s.status)
  const currentTime = usePlayer((s) => s.currentTime)
  const playerDuration = usePlayer((s) => s.duration)
  const volume = usePlayer((s) => s.volume)
  const index = usePlayer((s) => s.index)
  const queueLength = usePlayer((s) => s.queue.length)
  const queueOpen = usePlayer((s) => s.queueOpen)
  const error = usePlayer((s) => s.error)
  const shuffle = usePlayer((s) => s.shuffle)
  const loop = usePlayer((s) => s.loop)
  const player = playerStore.getState()

  const duration = playerDuration || song?.duration || 0
  const hasSong = index >= 0

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => handlePlayerKey(e, playerStore.getState(), currentSongDuration())
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <footer className="player-bar" aria-label="Player">
      {error && (
        <div className="player-error" role="alert">
          <span>{error}</span>
          <button type="button" aria-label="Dismiss" onClick={() => player.dismissError()}>
            ×
          </button>
        </div>
      )}

      <div className="now-playing">
        {song ? (
          <>
            <Cover coverId={song.coverId} size={48} />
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
        <div className="transport-buttons">
          <button
            type="button"
            className="icon-button"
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
          <button
            type="button"
            className="icon-button play-button"
            aria-label={status === 'playing' ? 'Pause' : 'Play'}
            disabled={!hasSong || status === 'loading'}
            onClick={() => player.togglePlay()}
          >
            {status === 'playing' ? <PauseIcon size={22} /> : <PlayIcon size={22} />}
          </button>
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
            className={loop === 'off' ? 'icon-button' : 'icon-button is-active'}
            aria-label={LOOP_LABELS[loop]}
            title={LOOP_LABELS[loop]}
            onClick={() => player.cycleLoop()}
          >
            <LoopIcon size={18} one={loop === 'one'} />
          </button>
        </div>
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
            onChange={(e) => player.seek(Number(e.currentTarget.value))}
          />
          <span className="time" data-testid="duration">
            {formatDuration(hasSong ? duration : undefined)}
          </span>
        </div>
      </div>

      <div className="player-extras">
        <SpeedControl />
        <SleepTimerControl />
        <button
          type="button"
          className="icon-button"
          aria-label="Queue"
          aria-pressed={queueOpen}
          disabled={queueLength === 0}
          onClick={() => player.toggleQueue()}
        >
          <QueueIcon />
        </button>
        <VolumeIcon />
        <input
          type="range"
          aria-label="Volume"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => player.setVolume(Number(e.currentTarget.value))}
        />
      </div>

      <QueuePanel open={queueOpen} />
    </footer>
  )
}

/**
 * Meter button, with the current speed in its tooltip and a menu of the speeds to choose from.
 *
 * @requirement REQ-PLAY-012
 * @see docs/srs/03-playback.md
 */
function SpeedControl() {
  const speed = usePlayer((s) => s.speed)
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={speed === 1 ? 'icon-button' : 'icon-button is-active'}
        aria-label={`Playback speed: ${speed}x`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Playback speed: ${speed}x`}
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
        className={sleepTimer === null ? 'icon-button' : 'icon-button is-active'}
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
function QueuePanel({ open }: { open: boolean }) {
  const queue = usePlayer((s) => s.queue)
  const index = usePlayer((s) => s.index)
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
          <ol>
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

function QueueEntry({ id, position, song, current }: { id: string; position: number; song?: SongRecord; current: boolean }) {
  const { listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  const title = song?.title ?? 'Unknown song'

  return (
    <li
      ref={setNodeRef}
      className={isDragging ? 'queue-entry dragging' : 'queue-entry'}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-current={current ? 'true' : undefined}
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
          <span className="muted">{song?.artist}</span>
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
    </li>
  )
}
