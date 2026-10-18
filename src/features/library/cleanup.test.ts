import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDb, type CoverRecord, type LocalTuneDb, type SongRecord } from '../../db/schema'
import { replaceSong } from './cleanup'

const song = (id: string, coverId?: string): SongRecord => ({
  id,
  sourceId: 's',
  relPath: id,
  format: 'mp3',
  size: 1,
  lastModified: 1,
  title: id,
  artist: 'A',
  album: 'B',
  albumKey: 'b\u0000a',
  coverId,
  addedAt: 1,
})
const cover = (id: string): CoverRecord => ({ id, mime: 'image/png', blob: new Blob([id]) })

let db: LocalTuneDb
let dbCount = 0
beforeEach(async () => {
  db = createDb(`cleanup-test-${++dbCount}`)
  await db.covers.bulkPut([cover('old'), cover('shared')])
  await db.songs.bulkPut([song('a', 'old'), song('b', 'shared'), song('c', 'shared')])
})
afterEach(async () => {
  await db.delete()
})

const coverIds = async () => (await db.covers.toCollection().primaryKeys()).sort()

describe('REQ-TAG-003: replacing a song after its cover was edited', () => {
  it('stores the new cover and deletes the old one when no song uses it any more', async () => {
    await replaceSong(db, song('a', 'new'), cover('new'))
    expect((await db.songs.get('a'))?.coverId).toBe('new')
    expect(await coverIds()).toEqual(['new', 'shared'])
  })

  it('keeps the old cover while another song uses it', async () => {
    await replaceSong(db, song('b'))
    expect((await db.songs.get('b'))?.coverId).toBeUndefined()
    expect(await coverIds()).toEqual(['old', 'shared'])
    await replaceSong(db, song('c'))
    expect(await coverIds()).toEqual(['old'])
  })

  it('keeps the cover when it didn’t change', async () => {
    await replaceSong(db, { ...song('a', 'old'), title: 'Renamed' }, cover('old'))
    expect(await coverIds()).toEqual(['old', 'shared'])
  })
})
