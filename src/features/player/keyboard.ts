import type { PlayerState } from './store'

const SEEK_SECONDS = 5

/** Input types the user doesn't type in. */
const NOT_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit'])

const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && !NOT_TEXT_INPUTS.has(target.type))

/**
 * `Space` plays or pauses; `ArrowLeft` and `ArrowRight` seek. They work wherever focus is, as a clicked button or
 * slider keeps it, except while typing in a text field. `duration` is 0 while the current song's isn't known.
 *
 * @requirement REQ-PLAY-010
 * @see docs/srs/03-playback.md
 */
export function handlePlayerKey(
  e: KeyboardEvent,
  player: Pick<PlayerState, 'status' | 'currentTime' | 'togglePlay' | 'seek' | 'endSong'>,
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
  }
}
