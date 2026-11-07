import type { PlaylistRecord } from '../../db/schema'
import { showToast } from '../../ui/toastStore'
import { libraryStore } from '../library/store'
import { sourcesStore } from '../sources/store'
import { exportFileName, playlistToM3u } from './m3u'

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
