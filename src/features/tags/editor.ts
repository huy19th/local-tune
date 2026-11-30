import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { db, type SongRecord } from '../../db/schema'
import { getFileHandleAt } from '../../platform/fs'
import { ensureWriteAccess } from '../../platform/permissions'
import { showToast } from '../../ui/toastStore'
import { replaceSong } from '../library/cleanup'
import { libraryStore } from '../library/store'
import { reloadLyrics } from '../lyrics/store'
import { playerStore } from '../player/player'
import { sourcesStore } from '../sources/store'
import { songCount, sharedCoverOf, sharedValuesOf, type BatchResult, type SharedValues } from './batch'
import type { CoverImage } from './cover'
import { EDITABLE_FORMATS, valuesOf, type TagChanges, type TagValues } from './form'
import { readFileTags, writeFileTags, type FileTags } from './tagFile'

interface TagEditorState {
  /** The song whose tags are being edited; null when the editor is closed. */
  songId: string | null
  /** The songs being edited together (REQ-TAG-004), as they were when the editor opened; null when closed. */
  batch: readonly SongRecord[] | null
}

/** One editor for the whole app, so it stays open whatever happens to the row it was opened from. */
export const tagEditorStore = createStore<TagEditorState>()(() => ({ songId: null, batch: null }))

export function useTagEditor<T>(selector: (state: TagEditorState) => T): T {
  return useStore(tagEditorStore, selector)
}

const sourceById = (id: string) => sourcesStore.getState().sources.find((s) => s.id === id)
const sourceOf = (song: SongRecord) => sourceById(song.sourceId)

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
  tagEditorStore.setState({ songId: song.id, batch: null })
}

/**
 * Opens the tag editor for several songs at once; one song gets the one-song editor. Call from a click:
 * folders without access are asked for first, and songs in folders that still have none are left out.
 *
 * @requirement REQ-TAG-004
 * @see docs/srs/06-tags.md
 */
export async function openBatchTagEditor(songs: readonly SongRecord[]) {
  const needAccess = [...new Set(songs.map((s) => s.sourceId))].filter((id) => sourceById(id)?.access !== 'granted')
  if (needAccess.length > 0) await sourcesStore.getState().restoreAccess(needAccess)
  const reachable = songs.filter((s) => sourceOf(s)?.access === 'granted')
  const left = songs.length - reachable.length
  if (left > 0) {
    showToast(
      reachable.length === 0
        ? 'These songs are in folders Local Tune needs access to.'
        : `Left out ${songCount(left)} in folders Local Tune needs access to.`,
    )
  }
  if (reachable.length === 1) tagEditorStore.setState({ songId: reachable[0]!.id, batch: null })
  else if (reachable.length > 1) tagEditorStore.setState({ songId: null, batch: reachable })
}

export function closeTagEditor() {
  tagEditorStore.setState({ songId: null, batch: null })
}

/** The reason an error gives, in words for the user. */
export function reasonOf(err: unknown): string {
  if (err instanceof DOMException && err.name === 'NotFoundError') return 'the file was moved or deleted'
  if (err instanceof DOMException && err.name === 'NotAllowedError') return 'no permission to change the file'
  return err instanceof Error ? err.message : String(err)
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

  return writeAndIndex(song, changes, cover)
}

/** Writes the changes into the song's file and indexes the file as written. Write access must be granted. */
async function writeAndIndex(song: SongRecord, changes: TagChanges, cover?: CoverImage | null): Promise<SongRecord> {
  const { handle } = await fileHandleOf(song)
  // REQ-TAG-002: a song that is playing lets go of its file just for the write, then carries on where it was.
  // A check that fails before the write leaves the song playing untouched.
  const player = playerStore.getState()
  let writing = false
  try {
    await writeFileTags(handle, await handle.getFile(), changes, cover, () => {
      writing = true
      player.releaseSong(song.id)
    })
  } finally {
    if (writing) await player.reloadSong(song.id)
  }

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
  if (changes.lyrics !== undefined) reloadLyrics(song.id) // REQ-LYR-003
  return updated
}

/** What the batch editor shows: the values and cover the songs share. */
export interface SharedTags {
  shared: SharedValues
  cover: CoverImage | null | 'multiple'
}

/**
 * Reads the tags of every song whose format can be written, one file at a time (only the shared cover is
 * kept, so a large selection isn't held in memory), and returns what they share. Rejects with a
 * `TagSaveError` naming the first song whose file can't be read.
 *
 * @requirement REQ-TAG-004
 * @see docs/srs/06-tags.md
 */
export async function loadSharedTags(
  songs: readonly SongRecord[],
  onProgress: (done: number, total: number) => void = () => {},
): Promise<SharedTags> {
  const editable = songs.filter((s) => EDITABLE_FORMATS.has(s.format))
  const values: TagValues[] = []
  let cover: CoverImage | null | 'multiple' | undefined
  for (const [i, song] of editable.entries()) {
    onProgress(i, editable.length)
    try {
      const tags = await loadSongTags(song)
      values.push(valuesOf(tags.props))
      cover = sharedCoverOf(cover, tags.cover)
    } catch (err) {
      throw new TagSaveError(`Couldn't read the tags of “${song.title}”: ${reasonOf(err)}.`)
    }
  }
  return { shared: sharedValuesOf(values), cover: cover ?? null }
}

/**
 * Writes the same changes — and the cover (an image) or its removal (null), if `cover` is given — into every
 * song whose format can be written, one file at a time, each as safely as one song (REQ-TAG-002). Permission
 * to change files is asked once per folder, before anything is written; songs in refused folders are
 * skipped. A file that fails doesn't stop the others. `stopped` is checked before each file. Call from a click.
 *
 * @requirement REQ-TAG-004
 * @see docs/srs/06-tags.md
 */
export async function saveBatchTags(
  songs: readonly SongRecord[],
  changes: TagChanges,
  cover: CoverImage | null | undefined,
  { onProgress = () => {}, stopped = () => false }: { onProgress?(done: number, total: number): void; stopped?(): boolean } = {},
): Promise<BatchResult> {
  const editable = songs.filter((s) => EDITABLE_FORMATS.has(s.format))
  const result: BatchResult = { saved: 0, readOnly: songs.length - editable.length, refused: 0, stopped: 0, failed: [] }

  const allowed = new Set<string>()
  for (const sourceId of new Set(editable.map((s) => s.sourceId))) {
    const source = sourceById(sourceId)
    if (source && (await ensureWriteAccess(source.handle))) allowed.add(sourceId)
  }
  const toWrite: SongRecord[] = []
  for (const song of editable) {
    if (allowed.has(song.sourceId)) toWrite.push(song)
    else if (sourceOf(song)) result.refused++
    else result.failed.push({ title: song.title, reason: 'its folder is no longer in your music sources' })
  }

  for (const [i, song] of toWrite.entries()) {
    if (stopped()) {
      result.stopped = toWrite.length - i
      break
    }
    onProgress(i, toWrite.length)
    try {
      await writeAndIndex(song, changes, cover)
      result.saved++
    } catch (err) {
      result.failed.push({ title: song.title, reason: reasonOf(err) })
    }
  }
  return result
}
