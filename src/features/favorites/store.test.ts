import { afterEach, describe, expect, it } from 'vitest'
import { createDb, type LocalTuneDb } from '../../db/schema'
import { createFavoritesStore } from './store'

let db: LocalTuneDb
afterEach(async () => {
  await db.delete()
})

function setup(name: string) {
  db = createDb(name)
  let clock = 100
  const make = () => createFavoritesStore({ db, now: () => clock++ })
  return { store: make(), reload: make }
}

describe('REQ-FAV-001: mark a song as favorite', () => {
  it('toggles a song on and off', async () => {
    const { store } = setup('fav-toggle')
    await store.getState().toggle('src:a.mp3')
    expect(store.getState().addedAt.has('src:a.mp3')).toBe(true)
    await store.getState().toggle('src:a.mp3')
    expect(store.getState().addedAt.has('src:a.mp3')).toBe(false)
  })

  it('updates the state before the write finishes', () => {
    const { store } = setup('fav-instant')
    void store.getState().toggle('src:a.mp3')
    expect(store.getState().addedAt.has('src:a.mp3')).toBe(true)
  })

  it('keeps favorites, with when they were added, across a reload', async () => {
    const { store, reload } = setup('fav-reload')
    await store.getState().toggle('src:a.mp3')
    await store.getState().toggle('src:b.mp3')
    await store.getState().toggle('src:c.mp3')
    await store.getState().toggle('src:b.mp3')

    const reloaded = reload()
    await reloaded.getState().load()
    expect([...reloaded.getState().addedAt]).toEqual([
      ['src:a.mp3', 100],
      ['src:c.mp3', 102],
    ])
  })

  it('removes a favorite', async () => {
    const { store, reload } = setup('fav-remove')
    await store.getState().toggle('src:a.mp3')
    await store.getState().remove('src:a.mp3')
    const reloaded = reload()
    await reloaded.getState().load()
    expect(reloaded.getState().addedAt.size).toBe(0)
  })
})
