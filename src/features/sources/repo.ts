import type { LocalTuneDb, SourceRecord } from '../../db/schema'

/**
 * Persistence for music sources. Folder handles are structured-cloneable, so they go straight into
 * IndexedDB (they can't be stored in localStorage).
 *
 * @requirement REQ-SRC-002
 * @see docs/srs/01-source.md
 */
export interface SourceRepo {
  /** All sources in the order they were added. */
  list(): Promise<SourceRecord[]>
  add(record: SourceRecord): Promise<void>
  replaceHandle(id: string, handle: FileSystemDirectoryHandle): Promise<void>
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
  }
}
