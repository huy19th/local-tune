import { useStore } from 'zustand'
import { db, type SongRecord } from '../../db/schema'
import { getFileAt } from '../../platform/fs'
import { showToast } from '../../ui/toastStore'
import { libraryStore } from '../library/store'
import { sourcesStore } from '../sources/store'
import { connectMediaSession } from './mediaSession'
import { queueSkippingUnavailable } from './queue'
import { createPlayerStore, type PlayerState } from './store'

/** One audio element for the whole app, kept in the page so the browser treats it as the media session. */
function createAudioElement(): HTMLAudioElement {
  const audio = document.createElement('audio')
  audio.preload = 'auto'
  audio.hidden = true
  document.body.append(audio)
  return audio
}

/** The player's audio element; the visualizer (REQ-UI-009) reads its sound. */
export const audioElement = createAudioElement()

const sourceOf = (songId: string) => {
  const song = libraryStore.getState().songById.get(songId)
  const source = song && sourcesStore.getState().sources.find((s) => s.id === song.sourceId)
  return { song, source }
}

/**
 * @requirement REQ-PLAY-001
 * @requirement REQ-SRC-003
 * @see docs/srs/03-playback.md
 */
export const playerStore = createPlayerStore({
  audio: audioElement,

  async loadFile(songId) {
    const { song, source } = sourceOf(songId)
    if (!song || !source) throw new DOMException('Song is no longer in the library', 'NotFoundError')
    return getFileAt(source.handle, song.relPath)
  },

  // REQ-SRC-003: playing a song from a folder without access asks to restore it.
  async ensureAccess(songId) {
    const { song, source } = sourceOf(songId)
    if (!song || !source) return true // loadFile reports the real problem
    if (source.access === 'granted') return true
    await sourcesStore.getState().restoreAccess([source.id])
    return sourcesStore.getState().sources.find((s) => s.id === source.id)?.access === 'granted'
  },

  describe(songId) {
    return libraryStore.getState().songById.get(songId)?.title ?? 'this song'
  },

  urls: { create: (file) => URL.createObjectURL(file), revoke: (url) => URL.revokeObjectURL(url) },

  settings: {
    get: async (key) => (await db.settings.get(key))?.value,
    set: async (key, value) => {
      await db.settings.put({ key, value })
    },
  },

  // REQ-PLAY-009: read from the index, as the library's song list may not have loaded yet at startup.
  async songsInLibrary(songIds) {
    return new Set(await db.songs.where(':id').anyOf([...songIds]).primaryKeys())
  },

  onPageHide(listener) {
    window.addEventListener('pagehide', listener)
  },

  notify: showToast,
})

/**
 * OS media keys and controls, where the browser has the Media Session API.
 *
 * @requirement REQ-PLAY-014
 * @see docs/srs/03-playback.md
 */
if ('mediaSession' in navigator && typeof MediaMetadata === 'function') {
  connectMediaSession(playerStore, {
    session: navigator.mediaSession,
    createMetadata: (init) => new MediaMetadata(init),
    song: (songId) => libraryStore.getState().songById.get(songId),
    onSongsChange: (listener) =>
      libraryStore.subscribe((state, previous) => {
        if (state.songById !== previous.songById) listener()
      }),
    loadCover: async (coverId) => (await db.covers.get(coverId))?.blob,
    urls: { create: (blob) => URL.createObjectURL(blob), revoke: (url) => URL.revokeObjectURL(url) },
    appIcon: { src: new URL(`${import.meta.env.BASE_URL}favicon.svg`, location.href).href, type: 'image/svg+xml', sizes: 'any' },
    duration: currentSongDuration,
  })
}

export function usePlayer<T>(selector: (state: PlayerState) => T): T {
  return useStore(playerStore, selector)
}

/** The song that is playing (or paused), if any. */
export function useCurrentSong() {
  const songId = usePlayer((s) => (s.index >= 0 ? s.queue[s.index] : undefined))
  return useStore(libraryStore, (s) => (songId ? s.songById.get(songId) : undefined))
}

/** The current song's duration: from the audio, or the library until its file is loaded. 0 while unknown. */
export function currentSongDuration(): number {
  const { index, queue, duration } = playerStore.getState()
  if (index < 0) return 0
  return duration || libraryStore.getState().songById.get(queue[index]!)?.duration || 0
}

/**
 * Shuffle play (REQ-UI-019): turns shuffle on (REQ-PLAY-003) and plays `songIds` from a random song. `play` starts
 * a list at an index; by default as the new queue.
 *
 * @requirement REQ-UI-019
 * @see docs/srs/07-ui.md
 */
export function playShuffled(
  songIds: readonly string[],
  play: (songIds: string[], index: number) => void = (ids, index) => void playerStore.getState().playList(ids, index),
) {
  if (songIds.length === 0) return
  if (!playerStore.getState().shuffle) playerStore.getState().toggleShuffle()
  play([...songIds], Math.floor(Math.random() * songIds.length))
}

/** Plays `songs` from `index` on, as the new queue (REQ-PLAY-002). */
export function playSongs(songs: readonly SongRecord[], index = 0) {
  void playerStore.getState().playList(songs.map((s) => s.id), index)
}

/** Plays a list, leaving unavailable songs out of the queue (REQ-PL-003). */
export function playSkippingUnavailable(songIds: readonly string[], isUnavailable: (songId: string) => boolean, index?: number) {
  const queue = queueSkippingUnavailable(songIds, isUnavailable, index)
  void playerStore.getState().playList(queue.songIds, queue.start)
}
