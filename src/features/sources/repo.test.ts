import { afterEach, describe, expect, it } from 'vitest'
import { createDb, type LocalTuneDb, type SongRecord, type SourceRecord } from '../../db/schema'
import { dexieSourceRepo } from './repo'

// fake-indexeddb can't clone real handles, so plain objects stand in for them here.
// Storing real handles is covered by e2e/sources.spec.ts.
const handle = (name: string) => ({ kind: 'directory', name }) as unknown as FileSystemDirectoryHandle
const record = (id: string, order: number): SourceRecord => ({ id, name: id, handle: handle(id), order, addedAt: 1 })

let db: LocalTuneDb
afterEach(async () => {
  await db.delete()
})

describe('REQ-SRC-002: source repo (IndexedDB)', () => {
  it('lists sources by the order they were added', async () => {
    db = createDb('repo-test-order')
    const repo = dexieSourceRepo(db)
    await repo.add(record('second', 1))
    await repo.add(record('first', 0))
    await repo.add(record('third', 2))
    expect((await repo.list()).map((r) => r.id)).toEqual(['first', 'second', 'third'])
  })

  it('replaces a stored handle', async () => {
    db = createDb('repo-test-replace')
    const repo = dexieSourceRepo(db)
    await repo.add(record('a', 0))
    await repo.replaceHandle('a', handle('new'))
    expect((await repo.list())[0]!.handle.name).toBe('new')
  })
})

describe('REQ-SRC-007: change the music folder in IndexedDB', () => {
  it('swaps the handle and name, keeps the ID and the rest, and clears the last scan', async () => {
    db = createDb('repo-test-change')
    const repo = dexieSourceRepo(db)
    await repo.add({ ...record('a', 0), lastScanAt: 5 })
    await repo.changeFolder('a', handle('Other'))
    const [stored, ...rest] = await repo.list()
    expect(rest).toEqual([])
    expect(stored).toEqual({ id: 'a', name: 'Other', handle: handle('Other'), order: 0, addedAt: 1 })
  })
})

describe('REQ-SRC-004: remove a source from IndexedDB', () => {
  const song = (sourceId: string, relPath: string, coverId?: string): SongRecord => ({
    id: `${sourceId}:${relPath}`,
    sourceId,
    relPath,
    format: 'mp3',
    size: 1,
    lastModified: 1,
    title: relPath,
    artist: 'A',
    album: 'B',
    albumKey: 'b\u0000a',
    coverId,
    addedAt: 1,
  })
  const cover = (id: string) => ({ id, mime: 'image/png', blob: new Blob(['x']) })

  it('deletes the handle, its songs, covers only they used, and its favorites and playlist entries', async () => {
    db = createDb('repo-test-remove')
    const repo = dexieSourceRepo(db)
    await repo.add(record('a', 0))
    await repo.add(record('b', 1))
    await db.songs.bulkAdd([song('a', '1.mp3', 'only-a'), song('a', '2.mp3', 'shared'), song('b', '3.mp3', 'shared')])
    await db.covers.bulkAdd([cover('only-a'), cover('shared')])
    // 'a:gone.mp3' is no longer in the index (e.g. deleted on disk), but still a favorite and in a playlist.
    await db.favorites.bulkAdd([
      { songId: 'a:1.mp3', addedAt: 1 },
      { songId: 'a:gone.mp3', addedAt: 1 },
      { songId: 'b:3.mp3', addedAt: 1 },
    ])
    await db.playlists.bulkAdd([
      { id: 'p1', name: 'Mixed', createdAt: 1, updatedAt: 1, songIds: ['b:3.mp3', 'a:1.mp3', 'a:gone.mp3'] },
      { id: 'p2', name: 'Only A', createdAt: 1, updatedAt: 1, songIds: ['a:2.mp3'] },
      { id: 'p3', name: 'Only B', createdAt: 1, updatedAt: 1, songIds: ['b:3.mp3'] },
    ])

    await repo.remove('a')

    expect((await repo.list()).map((r) => r.id)).toEqual(['b'])
    expect((await db.songs.toArray()).map((s) => s.id)).toEqual(['b:3.mp3'])
    expect((await db.covers.toArray()).map((c) => c.id)).toEqual(['shared'])
    expect((await db.favorites.toArray()).map((f) => f.songId)).toEqual(['b:3.mp3'])
    expect(Object.fromEntries((await db.playlists.toArray()).map((p) => [p.name, p.songIds]))).toEqual({
      Mixed: ['b:3.mp3'],
      'Only A': [], // the playlist itself stays
      'Only B': ['b:3.mp3'],
    })
  })

  it('does not mistake a source whose ID starts the same for the removed one', async () => {
    db = createDb('repo-test-remove-prefix')
    const repo = dexieSourceRepo(db)
    await repo.add(record('a', 0))
    await repo.add(record('ab', 1))
    await db.favorites.bulkAdd([{ songId: 'ab:1.mp3', addedAt: 1 }])
    await repo.remove('a')
    expect(await db.favorites.count()).toBe(1)
  })
})
