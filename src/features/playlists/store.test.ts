import { afterEach, describe, expect, it } from 'vitest'
import { createDb, type LocalTuneDb, type PlaylistRecord, type SongRecord } from '../../db/schema'
import type { Album } from '../library/grouping'
import { addedMessage, createPlaylistsStore, playlistCoverIds } from './store'

let db: LocalTuneDb
afterEach(async () => {
  await db.delete()
})

function setup(name: string) {
  db = createDb(name)
  let ids = 0
  let clock = 100
  const make = () => createPlaylistsStore({ db, newId: () => `pl${++ids}`, now: () => clock++ })
  return { store: make(), reload: make }
}

async function created(store: ReturnType<typeof setup>['store'], name: string) {
  const result = await store.getState().create(name)
  if (!result.ok) throw new Error(result.error)
  return result.id
}

const songIdsOf = (store: ReturnType<typeof setup>['store'], id: string) =>
  store.getState().playlists.find((p) => p.id === id)!.songIds

describe('REQ-PL-001: create, rename and delete playlists', () => {
  it('creates playlists, sorted by name, that survive a reload', async () => {
    const { store, reload } = setup('pl-create')
    await created(store, '  Road trip ')
    await created(store, 'chill')
    expect(store.getState().playlists.map((p) => p.name)).toEqual(['chill', 'Road trip'])

    const reloaded = reload()
    await reloaded.getState().load()
    expect(reloaded.getState().playlists.map((p) => p.name)).toEqual(['chill', 'Road trip'])
  })

  it('refuses an empty name and a name already used (ignoring case and spaces)', async () => {
    const { store } = setup('pl-names')
    expect(await store.getState().create('   ')).toEqual({ ok: false, error: 'Enter a name.' })
    await created(store, 'Road trip')
    expect(await store.getState().create(' road TRIP ')).toEqual({
      ok: false,
      error: 'There is already a playlist called “road TRIP”.',
    })
    expect(store.getState().playlists).toHaveLength(1)
  })

  it('renames a playlist, allowing a change of case but not another playlist’s name', async () => {
    const { store, reload } = setup('pl-rename')
    const id = await created(store, 'Road trip')
    await created(store, 'Chill')
    expect(await store.getState().rename(id, 'chill')).toMatchObject({ ok: false })
    expect(await store.getState().rename(id, '')).toMatchObject({ ok: false })
    expect(await store.getState().rename(id, 'ROAD TRIP')).toEqual({ ok: true, id })

    const reloaded = reload()
    await reloaded.getState().load()
    expect(reloaded.getState().playlists.map((p) => p.name)).toEqual(['Chill', 'ROAD TRIP'])
  })

  it('deletes a playlist', async () => {
    const { store, reload } = setup('pl-delete')
    const id = await created(store, 'Road trip')
    await store.getState().addSongs(id, ['src:a.mp3'])
    await store.getState().remove(id)
    expect(store.getState().playlists).toEqual([])
    const reloaded = reload()
    await reloaded.getState().load()
    expect(reloaded.getState().playlists).toEqual([])
  })
})

describe('REQ-PL-001: playlist covers', () => {
  // Songs s1…s6 on albums a, a, b, c, d, e; album "c" has no cover art.
  const albumOf: Record<string, string> = { s1: 'a', s2: 'a', s3: 'b', s4: 'c', s5: 'd', s6: 'e' }
  const songById = new Map(Object.entries(albumOf).map(([id, albumKey]) => [id, { id, albumKey } as SongRecord]))
  const albumByKey = new Map(
    ['a', 'b', 'c', 'd', 'e'].map((key) => [key, { key, coverId: key === 'c' ? undefined : `cover-${key}` } as Album]),
  )
  const coversOf = (...songIds: string[]) => playlistCoverIds({ songIds } as PlaylistRecord, songById, albumByKey)

  it("shows the first song's album cover when the playlist has fewer than 4 albums", () => {
    expect(coversOf('s3', 's1', 's2', 's5')).toEqual(['cover-b'])
    expect(coversOf('s1')).toEqual(['cover-a'])
  })

  it('shows the covers of the first 4 albums, in playlist order, once it has 4 or more', () => {
    expect(coversOf('s1', 's2', 's3', 's4', 's5', 's6')).toEqual(['cover-a', 'cover-b', undefined, 'cover-d'])
    expect(coversOf('s6', 's5', 's1', 's3')).toEqual(['cover-e', 'cover-d', 'cover-a', 'cover-b'])
  })

  it('ignores songs no longer in the library, and has no cover when none is left', () => {
    expect(coversOf('gone', 's5')).toEqual(['cover-d'])
    expect(coversOf('gone')).toEqual([])
    expect(coversOf()).toEqual([])
  })
})

describe('REQ-PL-002: add, remove and reorder songs', () => {
  it('adds songs at the end, skipping ones already in the playlist', async () => {
    const { store } = setup('pl-add')
    const id = await created(store, 'Mix')
    expect(await store.getState().addSongs(id, ['a', 'b'])).toEqual({ added: 2, alreadyIn: 0 })
    expect(await store.getState().addSongs(id, ['b', 'c', 'c'])).toEqual({ added: 1, alreadyIn: 2 })
    expect(await store.getState().addSongs(id, ['a'])).toEqual({ added: 0, alreadyIn: 1 })
    expect(songIdsOf(store, id)).toEqual(['a', 'b', 'c'])
  })

  it('removes and reorders songs, and keeps the order after a reload', async () => {
    const { store, reload } = setup('pl-order')
    const id = await created(store, 'Mix')
    await store.getState().addSongs(id, ['a', 'b', 'c', 'd'])
    await store.getState().move(id, 0, 2)
    expect(songIdsOf(store, id)).toEqual(['b', 'c', 'a', 'd'])
    await store.getState().move(id, 3, 0)
    expect(songIdsOf(store, id)).toEqual(['d', 'b', 'c', 'a'])
    await store.getState().removeSong(id, 'c')
    expect(songIdsOf(store, id)).toEqual(['d', 'b', 'a'])

    const reloaded = reload()
    await reloaded.getState().load()
    expect(songIdsOf(reloaded, id)).toEqual(['d', 'b', 'a'])
  })

  it('says what happened after adding', () => {
    expect(addedMessage('Mix', { added: 1, alreadyIn: 0 }, 'Sunrise')).toBe('Added “Sunrise” to “Mix”.')
    expect(addedMessage('Mix', { added: 0, alreadyIn: 1 }, 'Sunrise')).toBe('“Sunrise” is already in “Mix”.')
    expect(addedMessage('Mix', { added: 3, alreadyIn: 0 })).toBe('Added 3 songs to “Mix”.')
    expect(addedMessage('Mix', { added: 2, alreadyIn: 1 })).toBe('Added 2 songs to “Mix” (1 already in it).')
    expect(addedMessage('Mix', { added: 0, alreadyIn: 4 })).toBe('All 4 songs are already in “Mix”.')
  })
})
