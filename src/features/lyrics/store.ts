import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { booleanPreference, readPreference, writePreference } from '../../app/preferences'
import { getFileAt } from '../../platform/fs'
import { libraryStore } from '../library/store'
import { playerStore } from '../player/player'
import { sourcesStore } from '../sources/store'
import { parseLyrics, type ParsedLyrics } from './lrc'
import { readSongLyrics } from './source'

/**
 * The lyrics panel: whether it is open (remembered on this device) and the lyrics of the song that is playing,
 * read from its file when the panel is open and the song changes.
 *
 * @requirement REQ-LYR-001
 * @see docs/srs/08-lyrics.md
 */

export const LYRICS_OPEN = booleanPreference('lyrics-open', false)

export type LyricsStatus = 'idle' | 'loading' | 'ready' | 'none' | 'error'

export interface LyricsState {
  open: boolean
  /** The lyrics are shown large, in the full-screen player's Lyrics view (REQ-UI-026). Not remembered. */
  expanded: boolean
  /** The song the lyrics belong to. */
  songId: string | null
  status: LyricsStatus
  lyrics: ParsedLyrics | null
}

export const lyricsStore = createStore<LyricsState>()(() => ({
  open: readPreference(LYRICS_OPEN),
  expanded: false,
  songId: null,
  status: 'idle',
  lyrics: null,
}))

export function useLyrics<T>(selector: (state: LyricsState) => T): T {
  return useStore(lyricsStore, selector)
}

const currentSongId = () => {
  const { index, queue } = playerStore.getState()
  return index >= 0 ? (queue[index] ?? null) : null
}

let loadCount = 0

/** Reads the lyrics of `songId` (the playing song) into the store. */
async function load(songId: string | null) {
  const run = ++loadCount
  if (!songId) {
    lyricsStore.setState({ songId: null, status: 'idle', lyrics: null })
    return
  }
  lyricsStore.setState({ songId, status: 'loading', lyrics: null })
  try {
    const song = libraryStore.getState().songById.get(songId)
    const source = song && sourcesStore.getState().sources.find((s) => s.id === song.sourceId)
    if (!song || !source) throw new Error('not in the library')
    const text = await readSongLyrics(source.handle, song.relPath, await getFileAt(source.handle, song.relPath))
    if (run !== loadCount) return
    const lyrics = text ? parseLyrics(text) : null
    const empty = !lyrics || lyrics.lines.every((l) => !l.text)
    lyricsStore.setState({ status: empty ? 'none' : 'ready', lyrics: empty ? null : lyrics })
  } catch {
    if (run === loadCount) lyricsStore.setState({ status: 'error', lyrics: null })
  }
}

/** Opens or closes the panel. Opening it closes the queue panel, which takes the same place. */
export function toggleLyrics(open = !lyricsStore.getState().open) {
  lyricsStore.setState({ open })
  writePreference(LYRICS_OPEN, open)
  if (open && playerStore.getState().queueOpen) playerStore.getState().toggleQueue()
  if (open && lyricsStore.getState().songId !== currentSongId()) void load(currentSongId())
}

/** Whether the playing song's lyrics are wanted: the panel or the full-screen player shows them. */
const wanted = () => {
  const { open, expanded } = lyricsStore.getState()
  return open || expanded
}

/**
 * The lyrics are shown large in the full-screen player (REQ-UI-026), or no longer: call from its store.
 *
 * @requirement REQ-UI-026
 * @see docs/srs/07-ui.md
 */
export function setLyricsExpanded(expanded: boolean) {
  lyricsStore.setState({ expanded })
  if (expanded && lyricsStore.getState().songId !== currentSongId()) void load(currentSongId())
}

/** Reads the lyrics again, e.g. after they were edited (REQ-LYR-003), if `songId` is the song shown. */
export function reloadLyrics(songId: string) {
  if (lyricsStore.getState().songId === songId) void load(songId)
}

/** Follows the player: loads the playing song's lyrics while the panel is open; closes it when the queue opens. */
export function startLyrics() {
  playerStore.subscribe((state, previous) => {
    if (state.queueOpen && !previous.queueOpen && lyricsStore.getState().open) toggleLyrics(false)
    const songId = currentSongId()
    if (wanted() && songId !== lyricsStore.getState().songId) void load(songId)
  })
  // At startup the resumed song may play before the library and folders have loaded: try again once they have.
  const retry = () => {
    const { status, songId } = lyricsStore.getState()
    if (wanted() && status === 'error' && songId === currentSongId()) void load(songId)
  }
  libraryStore.subscribe((state, previous) => state.songById !== previous.songById && retry())
  sourcesStore.subscribe((state, previous) => state.sources !== previous.sources && retry())
  if (wanted()) void load(currentSongId())
}
