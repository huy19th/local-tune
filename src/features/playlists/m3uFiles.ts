import { navigationStore } from '../../app/navigation'
import type { PlaylistRecord } from '../../db/schema'
import { showToast } from '../../ui/toastStore'
import { libraryStore } from '../library/store'
import { sourcesStore } from '../sources/store'
import { decodeM3u, exportFileName, importedMessage, matchM3u, playlistNameFromFile, playlistToM3u, uniquePlaylistName } from './m3u'
import { playlistsStore } from './store'

// `showSaveFilePicker()` isn't in TypeScript's DOM lib yet (Chromium only, REQ-NFR-001).
interface SaveFilePickerOptions {
  suggestedName?: string
  startIn?: FileSystemHandle
  types?: { description?: string; accept: Record<string, string[]> }[]
}
type SaveFilePicker = (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandle>

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError'

/** Opens the save dialog in the music folder, or wherever the browser allows. Null when cancelled. */
async function pickSaveFile(suggestedName: string): Promise<FileSystemFileHandle | null> {
  const showSaveFilePicker = (window as unknown as { showSaveFilePicker: SaveFilePicker }).showSaveFilePicker
  const options: SaveFilePickerOptions = {
    suggestedName,
    types: [{ description: 'M3U playlist', accept: { 'audio/x-mpegurl': ['.m3u8'] } }],
  }
  const musicFolder = [...sourcesStore.getState().sources].sort((a, b) => a.order - b.order)[0]?.handle
  try {
    try {
      return await showSaveFilePicker(musicFolder ? { ...options, startIn: musicFolder } : options)
    } catch (err) {
      // The browser may refuse to start in the music folder; open the dialog anyway.
      if (isAbort(err) || !musicFolder) throw err
      return await showSaveFilePicker(options)
    }
  } catch (err) {
    if (isAbort(err)) return null
    throw err
  }
}

const reason = (err: unknown) => (err instanceof Error && err.message ? err.message : String(err))

/**
 * Saves a playlist as an `.m3u8` file the user picks, and says how it went. Cancelling does nothing.
 *
 * @requirement REQ-PL-004
 * @see docs/srs/05-playlists.md
 */
export async function exportPlaylist(playlist: PlaylistRecord): Promise<void> {
  const text = playlistToM3u(playlist.songIds, libraryStore.getState().songById)
  let handle: FileSystemFileHandle | null
  try {
    handle = await pickSaveFile(exportFileName(playlist.name))
  } catch (err) {
    showToast(`Couldn't open the save dialog: ${reason(err)}`)
    return
  }
  if (!handle) return
  try {
    const writable = await handle.createWritable()
    await writable.write(new Blob([text], { type: 'audio/x-mpegurl' }))
    await writable.close()
  } catch (err) {
    showToast(`Couldn't export “${playlist.name}”: ${reason(err)}`)
    return
  }
  showToast(`Exported “${playlist.name}” to ${handle.name}.`)
}

/**
 * Turns an `.m3u` / `.m3u8` file into a new playlist of the library songs it lists, then opens it. Says how
 * many songs were found; creates nothing when none were.
 *
 * @requirement REQ-PL-005
 * @see docs/srs/05-playlists.md
 */
export async function importPlaylistFile(file: File): Promise<void> {
  let text: string
  try {
    text = decodeM3u(await file.arrayBuffer(), file.name)
  } catch (err) {
    showToast(`Couldn't read “${file.name}”: ${reason(err)}`)
    return
  }
  const result = matchM3u(text, libraryStore.getState().songs)
  if (result.found === 0) {
    showToast(importedMessage(result, '', file.name))
    return
  }
  const playlists = playlistsStore.getState()
  // Always a new playlist: existing ones are never changed.
  const name = uniquePlaylistName(playlistNameFromFile(file.name), playlists.playlists)
  let created
  try {
    created = await playlists.create(name)
    if (created.ok) await playlists.addSongs(created.id, result.songIds)
  } catch (err) {
    created = { ok: false as const, error: reason(err) }
  }
  if (!created.ok) {
    showToast(`Couldn't import “${file.name}”: ${created.error}`)
    return
  }
  navigationStore.getState().show({ view: 'Playlists', playlistId: created.id })
  showToast(importedMessage(result, name, file.name))
}
