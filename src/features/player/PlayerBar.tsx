import { useStore } from 'zustand'
import { Cover } from '../../ui/Cover'
import { formatDuration } from '../../ui/format'
import { NextIcon, PauseIcon, PlayIcon, PreviousIcon, QueueIcon, VolumeIcon } from '../../ui/icons'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { libraryStore } from '../library/store'
import { playerStore, useCurrentSong, usePlayer } from './player'

/**
 * Always-visible player: now playing (with its favorite toggle), transport controls, seek bar, volume, queue.
 *
 * @requirement REQ-PLAY-001
 * @requirement REQ-PLAY-002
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
  const player = playerStore.getState()

  const duration = playerDuration || song?.duration || 0
  const hasSong = index >= 0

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
            disabled={!hasSong || index >= queueLength - 1}
            onClick={() => void player.next()}
          >
            <NextIcon />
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
      </div>

      {queueOpen && <QueuePanel />}
    </footer>
  )
}

/**
 * @requirement REQ-PLAY-002
 * @see docs/srs/03-playback.md
 */
function QueuePanel() {
  const queue = usePlayer((s) => s.queue)
  const index = usePlayer((s) => s.index)
  const songById = useStore(libraryStore, (s) => s.songById)

  return (
    <aside className="queue-panel" aria-label="Queue">
      <h2>Queue</h2>
      <ol>
        {queue.map((id, i) => {
          const song = songById.get(id)
          return (
            <li key={`${i}:${id}`} aria-current={i === index ? 'true' : undefined}>
              <button type="button" onClick={() => void playerStore.getState().jumpTo(i)}>
                <span className="queue-title">{song?.title ?? 'Unknown song'}</span>
                <span className="muted">{song?.artist}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}
