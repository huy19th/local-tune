import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { booleanPreference, readPreference, writePreference } from '../../app/preferences'
import { lyricsStore, setLyricsPreview, toggleLyrics } from '../lyrics/store'
import { playerStore } from '../player/player'

/**
 * Whether the Now playing panel is open, remembered on this device. It takes the place of the queue and lyrics
 * panels: opening one of the three closes the others.
 *
 * @requirement REQ-UI-018
 * @see docs/srs/07-ui.md
 */

export const NOW_PLAYING_OPEN = booleanPreference('now-playing-open', false)

export const nowPlayingStore = createStore<{ open: boolean }>()(() => ({ open: readPreference(NOW_PLAYING_OPEN) }))

export function useNowPlayingOpen(): boolean {
  return useStore(nowPlayingStore, (s) => s.open)
}

export function toggleNowPlaying(open = !nowPlayingStore.getState().open) {
  nowPlayingStore.setState({ open })
  writePreference(NOW_PLAYING_OPEN, open)
  setLyricsPreview(open)
  if (!open) return
  if (playerStore.getState().queueOpen) playerStore.getState().toggleQueue()
  if (lyricsStore.getState().open) toggleLyrics(false)
}

/** Closes the panel when the queue or lyrics panel opens. Call once. */
export function startNowPlaying() {
  playerStore.subscribe((state, previous) => {
    if (state.queueOpen && !previous.queueOpen && nowPlayingStore.getState().open) toggleNowPlaying(false)
  })
  lyricsStore.subscribe((state, previous) => {
    if (state.open && !previous.open && nowPlayingStore.getState().open) toggleNowPlaying(false)
  })
  if (!nowPlayingStore.getState().open) return
  // Both remembered open: the lyrics panel, opened last, keeps the place.
  if (lyricsStore.getState().open) toggleNowPlaying(false)
  else setLyricsPreview(true)
}
