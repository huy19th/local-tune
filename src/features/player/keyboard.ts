import type { PlayerState } from './store'

const SEEK_SECONDS = 5
const VOLUME_STEP = 0.05

/** Input types the user doesn't type in. */
const NOT_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit'])

const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && !NOT_TEXT_INPUTS.has(target.type))

type KeyPlayer = Pick<PlayerState, 'status' | 'currentTime' | 'volume' | 'togglePlay' | 'seek' | 'endSong' | 'setVolume'>

/** One shortcut: the `KeyboardEvent.key` values it answers to, and what it does. */
export interface PlayerShortcut {
  keys: readonly string[]
  /** What it does, as the "Keyboard shortcuts" list shows it (REQ-UI-017). */
  label: string
  group: 'Playback' | 'Volume'
  run(e: KeyboardEvent, player: KeyPlayer, duration: number): void
}

const seek = (step: number) => (_e: KeyboardEvent, player: KeyPlayer, duration: number) => {
  if (!duration) return
  const target = Math.min(duration, Math.max(0, player.currentTime + step))
  if (target === duration && player.status === 'paused') player.endSong()
  else player.seek(target)
}

// Rounded, so adding steps doesn't leave values like 0.8500000000000001.
const changeVolume = (step: number) => (_e: KeyboardEvent, player: KeyPlayer) =>
  player.setVolume(Math.round((player.volume + step) * 100) / 100)

/**
 * Every key the app handles, in the order the "Keyboard shortcuts" list shows them (REQ-UI-017): the handler and
 * the list both read this table, so the list can't get out of date.
 *
 * @requirement REQ-PLAY-010
 * @requirement REQ-PLAY-011
 * @requirement REQ-UI-017
 * @see docs/srs/03-playback.md
 * @see docs/srs/07-ui.md
 */
export const PLAYER_SHORTCUTS: readonly PlayerShortcut[] = [
  {
    keys: [' '],
    label: 'Play or pause',
    group: 'Playback',
    run: (e, player) => {
      if (!e.repeat) player.togglePlay()
    },
  },
  { keys: ['ArrowLeft'], label: `Back ${SEEK_SECONDS} seconds`, group: 'Playback', run: seek(-SEEK_SECONDS) },
  { keys: ['ArrowRight'], label: `Forward ${SEEK_SECONDS} seconds`, group: 'Playback', run: seek(SEEK_SECONDS) },
  { keys: ['ArrowUp'], label: 'Volume up', group: 'Volume', run: changeVolume(VOLUME_STEP) },
  { keys: ['ArrowDown'], label: 'Volume down', group: 'Volume', run: changeVolume(-VOLUME_STEP) },
]

/** How a key is drawn on a key cap. */
export function keyCapOf(key: string): string {
  return { ' ': 'Space', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }[key] ?? key
}

/**
 * `Space` plays or pauses; `ArrowLeft` and `ArrowRight` seek; `ArrowUp` and `ArrowDown` change the volume (see
 * `PLAYER_SHORTCUTS`). They work wherever focus is, as a clicked button or slider keeps it, except while typing in a
 * text field. `duration` is 0 while the current song's isn't known.
 *
 * @requirement REQ-PLAY-010
 * @requirement REQ-PLAY-011
 * @see docs/srs/03-playback.md
 */
export function handlePlayerKey(e: KeyboardEvent, player: KeyPlayer, duration: number) {
  if (e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || isTextField(e.target)) return
  const shortcut = PLAYER_SHORTCUTS.find((s) => s.keys.includes(e.key))
  if (!shortcut) return
  e.preventDefault()
  shortcut.run(e, player, duration)
}
