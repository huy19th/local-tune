import type { LocalTuneDb, SourceRecord } from '../../db/schema'
import { deleteSongs, songIdPrefix } from '../library/cleanup'

/**
 * Persistence for music sources. Folder handles are structured-cloneable, so they go straight into
 * IndexedDB (they can't be stored in localStorage).
 *
 * @requirement REQ-SRC-002
 * @requirement REQ-SRC-004
 * @see docs/srs/01-source.md
 */
export interface SourceRepo {
  /** All sources in the order they were added. */
  list(): Promise<SourceRecord[]>
  add(record: SourceRecord): Promise<void>
  replaceHandle(id: string, handle: FileSystemDirectoryHandle): Promise<void>
  /**
   * Deletes the source's handle, its songs, covers only they used, and its favorites and playlist
   * entries — all or nothing. Never touches files on disk.
   */
  remove(id: string): Promise<void>
}

export function dexieSourceRepo(db: LocalTuneDb): SourceRepo {
  return {
    list: () => db.sources.orderBy('order').toArray(),
    add: async (record) => {
      await db.sources.add(record)
    },
    replaceHandle: async (id, handle) => {
      await db.sources.update(id, { handle })
    },
    remove: (id) =>
      db.transaction('rw', [db.sources, db.songs, db.covers, db.favorites, db.playlists], async () => {
        const songIds = (await db.songs.where('sourceId').equals(id).primaryKeys()) as string[]
        await deleteSongs(db, songIds)
        // By ID prefix, so entries for songs already gone from the index (e.g. deleted files) go too.
        const prefix = songIdPrefix(id)
        await db.favorites.where('songId').startsWith(prefix).delete()
        await db.playlists
          .filter((p) => p.songIds.some((songId) => songId.startsWith(prefix)))
          .modify((p) => {
            p.songIds = p.songIds.filter((songId) => !songId.startsWith(prefix))
          })
        await db.sources.delete(id)
      }),
  }
}
