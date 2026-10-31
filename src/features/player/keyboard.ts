import type { PlayerState } from './store'

const SEEK_SECONDS = 5
const VOLUME_STEP = 0.05

/** Input types the user doesn't type in. */
const NOT_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit'])

const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && !NOT_TEXT_INPUTS.has(target.type))

/**
 * `Space` plays or pauses; `ArrowLeft` and `ArrowRight` seek; `ArrowUp` and `ArrowDown` change the volume. They work
 * wherever focus is, as a clicked button or slider keeps it, except while typing in a text field. `duration` is 0
 * while the current song's isn't known.
 *
 * @requirement REQ-PLAY-010
 * @requirement REQ-PLAY-011
 * @see docs/srs/03-playback.md
 */
export function handlePlayerKey(
  e: KeyboardEvent,
  player: Pick<PlayerState, 'status' | 'currentTime' | 'volume' | 'togglePlay' | 'seek' | 'endSong' | 'setVolume'>,
  duration: number,
) {
  if (e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || isTextField(e.target)) return
  if (e.key === ' ') {
    e.preventDefault()
    if (!e.repeat) player.togglePlay()
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    if (!duration) return
    const step = e.key === 'ArrowRight' ? SEEK_SECONDS : -SEEK_SECONDS
    const target = Math.min(duration, Math.max(0, player.currentTime + step))
    if (target === duration && player.status === 'paused') player.endSong()
    else player.seek(target)
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault()
    const step = e.key === 'ArrowUp' ? VOLUME_STEP : -VOLUME_STEP
    // Rounded, so adding steps doesn't leave values like 0.8500000000000001.
    player.setVolume(Math.round((player.volume + step) * 100) / 100)
  }
}
