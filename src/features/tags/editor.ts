import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { db, type SongRecord } from '../../db/schema'
import { getFileHandleAt } from '../../platform/fs'
import { ensureWriteAccess } from '../../platform/permissions'
import { showToast } from '../../ui/toastStore'
import { replaceSong } from '../library/cleanup'
import { libraryStore } from '../library/store'
import { playerStore } from '../player/player'
import { sourcesStore } from '../sources/store'
import type { CoverImage } from './cover'
import type { TagChanges } from './form'
import { readFileTags, writeFileTags, type FileTags } from './tagFile'

interface TagEditorState {
  /** The song whose tags are being edited; null when the editor is closed. */
  songId: string | null
}

/** One editor for the whole app, so it stays open whatever happens to the row it was opened from. */
export const tagEditorStore = createStore<TagEditorState>()(() => ({ songId: null }))

export function useTagEditor<T>(selector: (state: TagEditorState) => T): T {
  return useStore(tagEditorStore, selector)
}

const sourceOf = (song: SongRecord) => sourcesStore.getState().sources.find((s) => s.id === song.sourceId)

/**
 * Opens the tag editor for a song. Call from a click: a folder without access is asked for first.
 *
 * @requirement REQ-TAG-001
 * @see docs/srs/06-tags.md
 */
export async function openTagEditor(song: SongRecord) {
  const source = sourceOf(song)
  if (source && source.access !== 'granted') {
    await sourcesStore.getState().restoreAccess([source.id])
    if (sourceOf(song)?.access !== 'granted') {
      showToast(`“${song.title}” is in a folder Local Tune needs access to.`)
      return
    }
  }
  tagEditorStore.setState({ songId: song.id })
}

export function closeTagEditor() {
  tagEditorStore.setState({ songId: null })
}

async function fileHandleOf(song: SongRecord) {
  const source = sourceOf(song)
  if (!source) throw new Error('its folder is no longer in your music sources')
  return { source, handle: await getFileHandleAt(source.handle, song.relPath) }
}

/** Reads the song's tags and cover art from its file, for the editor to show. */
export async function loadSongTags(song: SongRecord): Promise<FileTags> {
  const { handle } = await fileHandleOf(song)
  return readFileTags(await handle.getFile())
}

/** A save that didn't happen, with the reason to show the user. */
export class TagSaveError extends Error {}

/**
 * Writes the changed tags — and the new cover (an image) or its removal (null), if `cover` is given — into the
 * song's file, then updates the index and every view from the written file — no rescan. The song keeps its
 * ID, so favorites and playlists keep it. Call from a click: the first write to a folder asks for permission
 * to change files in it.
 *
 * @requirement REQ-TAG-001
 * @requirement REQ-TAG-002
 * @requirement REQ-TAG-003
 * @see docs/srs/06-tags.md
 */
export async function saveSongTags(song: SongRecord, changes: TagChanges, cover?: CoverImage | null): Promise<SongRecord> {
  const source = sourceOf(song)
  if (!source) throw new TagSaveError('Its folder is no longer in your music sources.')
  if (!(await ensureWriteAccess(source.handle))) {
    throw new TagSaveError(
      `Local Tune needs permission to change files in “${source.name}” to save tags. Nothing was changed.`,
    )
  }

  const { handle } = await fileHandleOf(song)
  await writeFileTags(handle, await handle.getFile(), changes, cover)

  // Index the file as written: the scanner's own reading, with the new size and date, so a rescan skips it.
  const { readSong } = await import('../library/scanner')
  const { song: updated, cover: newCover } = await readSong(await handle.getFile(), {
    sourceId: song.sourceId,
    relPath: song.relPath,
    format: song.format,
    addedAt: song.addedAt,
  })
  await replaceSong(db, updated, newCover)
  libraryStore.getState().updateSong(updated)
  await playerStore.getState().reloadSong(song.id)
  return updated
}
