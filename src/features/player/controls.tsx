import { useRef, useState } from 'react'
import { usePreference } from '../../app/preferences'
import { formatDuration } from '../../ui/format'
import { CheckIcon, LoopIcon, MoonIcon, NextIcon, PauseIcon, PlayIcon, PreviousIcon, QueueIcon, ShuffleIcon, SpeedIcon, VolumeIcon } from '../../ui/icons'
import { PopupMenu } from '../../ui/Menu'
import { SoundButton } from '../audio/SoundButton'
import { LyricsButton } from '../lyrics/LyricsPanel'
import { playerStore, useCurrentSong, usePlayer } from './player'
import { SHOW_LYRICS, SHOW_SLEEP_TIMER, SHOW_SOUND, SHOW_SPEED } from './playerButtons'
import { PLAYBACK_SPEEDS, SLEEP_MINUTES, type LoopMode, type SleepChoice } from './store'

/*
 * The player's controls, shared by the player bar and the full-screen player (REQ-UI-026).
 */

const LOOP_LABELS: Record<LoopMode, string> = { off: 'Loop: off', all: 'Loop: list', one: 'Loop: one song' }

/**
 * The extra buttons chosen in Settings → Player buttons (REQ-UI-025), then Queue, which is always shown.
 * `lyrics: false` leaves out the Lyrics button (the full-screen player has a Lyrics view instead); `onQueue` runs
 * after the queue panel opens or closes (the full-screen player closes to show it).
 *
 * @requirement REQ-UI-025
 * @see docs/srs/07-ui.md
 */
export function PlayerExtras({ lyrics = true, onQueue }: { lyrics?: boolean; onQueue?: () => void }) {
  const [speed] = usePreference(SHOW_SPEED)
  const [sleepTimer] = usePreference(SHOW_SLEEP_TIMER)
  const [sound] = usePreference(SHOW_SOUND)
  const [lyricsButton] = usePreference(SHOW_LYRICS)
  return (
    <>
      {speed && <SpeedControl />}
      {sleepTimer && <SleepTimerControl />}
      {sound && <SoundButton />}
      {lyrics && lyricsButton && <LyricsButton />}
      <QueueButton onToggle={onQueue} />
    </>
  )
}

/**
 * Shuffle, Previous, Play/Pause, Next, Loop. The on/off buttons here and in the bar (Shuffle, Loop, Queue, Lyrics,
 * Sound, Speed, Sleep timer) carry the `toggle` class: muted while off, accent and a dot while on.
 *
 * @requirement REQ-UI-015
 * @see docs/srs/07-ui.md
 */
export function TransportButtons() {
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

export function PlayPauseButton() {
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
export function SeekBar() {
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
export function QueueButton({ onToggle }: { onToggle?: () => void }) {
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

export function VolumeControl() {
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
 * Meter button, with the current speed in its tooltip and a menu of the speeds to choose from.
 *
 * @requirement REQ-PLAY-012
 * @requirement REQ-AUD-002
 * @see docs/srs/03-playback.md
 * @see docs/srs/09-audio.md
 */
export function SpeedControl() {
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
export function SleepTimerControl() {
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
