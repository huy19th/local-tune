import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDb, type LocalTuneDb, type SongRecord } from '../../db/schema'
import type { ScanMessage, ScanRequest } from '../../workers/scan.worker'
import { createLibraryStore, type WorkerLike } from './store'

const song = (id: string, sourceId: string): SongRecord => ({
  id,
  sourceId,
  relPath: id,
  format: 'mp3',
  size: 1,
  lastModified: 1,
  title: id,
  artist: 'A',
  album: 'B',
  albumKey: 'b\u0000a',
  addedAt: 1,
})

/** A worker the test drives by hand. */
function fakeWorker() {
  const worker = {
    onmessage: null as WorkerLike['onmessage'],
    onerror: null as WorkerLike['onerror'],
    requests: [] as ScanRequest[],
    terminated: false,
    postMessage(message: ScanRequest) {
      worker.requests.push(message)
    },
    terminate() {
      worker.terminated = true
    },
    send(data: ScanMessage) {
      worker.onmessage?.({ data } as MessageEvent<ScanMessage>)
    },
  }
  return worker
}

let db: LocalTuneDb
afterEach(async () => {
  await db.delete()
})

describe('REQ-LIB-003: library counts from the cache', () => {
  it('loads song counts per source without scanning', async () => {
    db = createDb('library-store-counts')
    await db.songs.bulkAdd([song('1', 'a'), song('2', 'a'), song('3', 'b')])
    let workers = 0
    const store = createLibraryStore({ db, createWorker: () => (workers++, fakeWorker()) })
    await store.getState().loadCounts()
    expect(store.getState().bySource).toEqual({ a: { songCount: 2 }, b: { songCount: 1 } })
    expect(workers).toBe(0)
  })
})

describe('REQ-LIB-001: scanning a source in a worker', () => {
  it('sends the handle to the worker, shows progress, then the new count', async () => {
    db = createDb('library-store-scan')
    const worker = fakeWorker()
    const store = createLibraryStore({ db, createWorker: () => worker })
    const handle = { name: 'Music' } as FileSystemDirectoryHandle

    const done = store.getState().scanSource('a', handle)
    expect(worker.requests).toEqual([{ sourceId: 'a', handle }])
    expect(store.getState().bySource.a?.scanning).toEqual({ filesSeen: 0, songsFound: 0, skipped: 0 })

    worker.send({ type: 'progress', filesSeen: 5, songsFound: 4, skipped: 1 })
    expect(store.getState().bySource.a?.scanning).toEqual({ filesSeen: 5, songsFound: 4, skipped: 1 })

    await db.songs.bulkAdd([song('1', 'a'), song('2', 'a')]) // what the worker would have written
    worker.send({ type: 'done', filesSeen: 3, songsFound: 2, skipped: 1, added: 2, updated: 0, removed: 0, rescan: false })
    await done
    expect(store.getState().bySource.a).toEqual({
      songCount: 2,
      scanning: undefined,
      error: undefined,
      lastScan: { filesSeen: 3, songsFound: 2, skipped: 1, added: 2, updated: 0, removed: 0, rescan: false },
    })
    expect(worker.terminated).toBe(true)
  })

  it('reports a failed scan', async () => {
    db = createDb('library-store-error')
    const worker = fakeWorker()
    const store = createLibraryStore({ db, createWorker: () => worker })
    const done = store.getState().scanSource('a', {} as FileSystemDirectoryHandle)
    worker.send({ type: 'error', message: 'boom' })
    await done
    expect(store.getState().bySource.a).toMatchObject({ songCount: 0, error: 'boom', scanning: undefined })
  })

  it('ends the scan with an error when the worker itself crashes, instead of hanging', async () => {
    db = createDb('library-store-crash')
    const worker = fakeWorker()
    const store = createLibraryStore({ db, createWorker: () => worker })
    const done = store.getState().scanSource('a', {} as FileSystemDirectoryHandle)
    worker.onerror?.({ message: 'Failed to load worker script', preventDefault() {} } as ErrorEvent)
    await done
    expect(store.getState().bySource.a).toMatchObject({ error: 'Failed to load worker script', scanning: undefined })
    expect(worker.terminated).toBe(true)
  })

  it('catch-up: scans only granted sources that never finished a scan, once per session', async () => {
    db = createDb('library-store-catchup')
    const started: string[] = []
    const workers: ReturnType<typeof fakeWorker>[] = []
    const store = createLibraryStore({
      db,
      createWorker: () => {
        const w = fakeWorker()
        const post = w.postMessage
        w.postMessage = (m) => (started.push(m.sourceId), post(m))
        workers.push(w)
        return w
      },
    })
    const handle = {} as FileSystemDirectoryHandle
    const sources = [
      { id: 'never-scanned', handle, access: 'granted' as const },
      { id: 'scanned', handle, access: 'granted' as const, lastScanAt: 5 },
      { id: 'needs-access', handle, access: 'prompt' as const },
    ]
    store.getState().scanUnscanned(sources)
    expect(started).toEqual(['never-scanned'])

    // The scan fails: it is not retried on later calls in this session (no loop).
    workers[0]!.send({ type: 'error', message: 'boom' })
    await vi.waitFor(() => expect(store.getState().bySource['never-scanned']?.error).toBe('boom'))
    store.getState().scanUnscanned(sources)
    expect(started).toEqual(['never-scanned'])

    // Access restored later: that source gets its catch-up scan.
    store.getState().scanUnscanned([{ ...sources[2]!, access: 'granted' }])
    expect(started).toEqual(['never-scanned', 'needs-access'])
  })

  it('does not start a second scan of a source that is already scanning', async () => {
    db = createDb('library-store-dup')
    let workers = 0
    const store = createLibraryStore({ db, createWorker: () => (workers++, fakeWorker()) })
    void store.getState().scanSource('a', {} as FileSystemDirectoryHandle)
    await store.getState().scanSource('a', {} as FileSystemDirectoryHandle)
    expect(workers).toBe(1)
  })
})

describe('REQ-SRC-007: rescan after the music folder changed', () => {
  it('a stopped scan can be followed at once by a scan of the new folder', async () => {
    db = createDb('library-store-restart')
    const workers: ReturnType<typeof fakeWorker>[] = []
    const store = createLibraryStore({ db, createWorker: () => (workers.push(fakeWorker()), workers.at(-1)!) })
    const oldFolder = { name: 'old' } as FileSystemDirectoryHandle
    const newFolder = { name: 'new' } as FileSystemDirectoryHandle
    const first = store.getState().scanSource('a', oldFolder)

    store.getState().stopScan('a')
    await first
    expect(workers[0]!.terminated).toBe(true)
    expect(store.getState().bySource.a?.scanning).toBeUndefined()

    const second = store.getState().scanSource('a', newFolder)
    expect(workers).toHaveLength(2)
    expect(workers[1]!.requests[0]?.handle).toBe(newFolder)
    expect(store.getState().bySource.a?.scanning).toEqual({ filesSeen: 0, songsFound: 0, skipped: 0 })
    const result = { filesSeen: 0, songsFound: 0, skipped: 0, added: 1, updated: 0, removed: 2, rescan: true }
    workers[1]!.send({ type: 'done', ...result })
    await second
    expect(store.getState().bySource.a?.lastScan).toEqual(result)
  })
})

describe('REQ-SRC-004: forget a removed source', () => {
  it('stops its running scan and drops its state', async () => {
    db = createDb('library-store-forget')
    await db.songs.bulkAdd([song('1', 'a'), song('2', 'b')])
    const worker = fakeWorker()
    const store = createLibraryStore({ db, createWorker: () => worker })
    await store.getState().loadCounts()
    const scan = store.getState().scanSource('a', {} as FileSystemDirectoryHandle)

    store.getState().stopScan('a')
    await scan // settles instead of hanging
    expect(worker.terminated).toBe(true)

    await db.songs.delete('1') // what removing the source does in IndexedDB
    await store.getState().forgetSource('a')
    expect(store.getState().bySource).toEqual({ b: { songCount: 1 } })
    expect(store.getState().songs.map((s) => s.id)).toEqual(['2'])

    // A late message from the stopped worker changes nothing.
    worker.send({ type: 'error', message: 'late' })
    await Promise.resolve()
    expect(store.getState().bySource.a).toBeUndefined()
  })
})

describe('REQ-TAG-001: update one song after a tag edit', () => {
  it('replaces the song in the list and the lookup, without reloading', async () => {
    db = createDb('library-store-update')
    await db.songs.bulkAdd([song('1', 'a'), song('2', 'a')])
    const store = createLibraryStore({ db, createWorker: fakeWorker })
    await store.getState().loadSongs()
    const before = store.getState().songs

    store.getState().updateSong({ ...song('2', 'a'), title: 'New title' })
    expect(store.getState().songs).not.toBe(before)
    expect(store.getState().songs.map((s) => s.title)).toEqual(['1', 'New title'])
    expect(store.getState().songById.get('2')?.title).toBe('New title')

    // A song that isn't in the library isn't added.
    store.getState().updateSong(song('3', 'a'))
    expect(store.getState().songs).toHaveLength(2)
  })
})
