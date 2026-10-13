import { afterEach, describe, expect, it } from 'vitest'
import { createDb, type LocalTuneDb } from './schema'

let db: LocalTuneDb

afterEach(async () => {
  await db.delete()
})

describe('db schema', () => {
  it('creates all tables', async () => {
    db = createDb('schema-test-tables')
    await db.open()
    expect(db.tables.map((t) => t.name).sort()).toEqual(
      ['covers', 'favorites', 'playlists', 'settings', 'songs', 'sources'].sort(),
    )
  })

  it('queries songs by the sourceId and albumKey indexes', async () => {
    db = createDb('schema-test-songs')
    const base = { format: 'mp3' as const, size: 1, lastModified: 1, artist: 'A', album: 'X', addedAt: 1 }
    await db.songs.bulkAdd([
      { ...base, id: 's1:a.mp3', sourceId: 's1', relPath: 'a.mp3', title: 'a', albumKey: 'x|a' },
      { ...base, id: 's1:b.mp3', sourceId: 's1', relPath: 'b.mp3', title: 'b', albumKey: 'y|a' },
      { ...base, id: 's2:c.mp3', sourceId: 's2', relPath: 'c.mp3', title: 'c', albumKey: 'x|a' },
    ])
    expect(await db.songs.where('sourceId').equals('s1').count()).toBe(2)
    expect(await db.songs.where('albumKey').equals('x|a').primaryKeys()).toEqual(['s1:a.mp3', 's2:c.mp3'])
  })

  it('v2: queries songs by cover (to find unused covers)', async () => {
    db = createDb('schema-test-cover')
    const base = { format: 'mp3' as const, size: 1, lastModified: 1, artist: 'A', album: 'X', albumKey: 'x|a', addedAt: 1 }
    await db.songs.bulkAdd([
      { ...base, id: 's1:a.mp3', sourceId: 's1', relPath: 'a.mp3', title: 'a', coverId: 'c1' },
      { ...base, id: 's1:b.mp3', sourceId: 's1', relPath: 'b.mp3', title: 'b' },
    ])
    expect(await db.songs.where('coverId').equals('c1').primaryKeys()).toEqual(['s1:a.mp3'])
  })
})
