import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { db, type LocalTuneDb, type SongRecord } from '../../db/schema'
import type { ScanMessage, ScanRequest } from '../../workers/scan.worker'
import { groupAlbums, groupArtists, type Album, type Artist } from './grouping'
import type { ScanProgress, ScanResult } from './scanner'

export interface SourceLibrary {
  /** Songs from this source in the library index. */
  songCount: number
  /** Present while a scan of this source is running. */
  scanning?: ScanProgress
  /** Result of the last scan in this session. */
  lastScan?: ScanResult
  error?: string
}

export interface LibraryState {
  bySource: Record<string, SourceLibrary>
  /** Every song in the index, in no particular order (REQ-LIB-004). */
  songs: SongRecord[]
  songById: ReadonlyMap<string, SongRecord>
  /** False until the song list has been read once — before that, a song missing from it may still exist. */
  songsLoaded: boolean
  /** Reads all songs from the cached index. */
  loadSongs(): Promise<void>
  /** Replaces one song in the list (already written to the index), e.g. after its tags were edited (REQ-TAG-001). */
  updateSong(song: SongRecord): void
  /** Reads song counts from the cached index, without scanning (REQ-LIB-003). */
  loadCounts(): Promise<void>
  /** Scans a source in a worker; resolves when the scan ends (REQ-LIB-001..003). */
  scanSource(sourceId: string, handle: FileSystemDirectoryHandle): Promise<void>
  /**
   * Scans sources that have access but have never finished a scan — added before scanning existed, or
   * interrupted by closing the page. Each is tried at most once per session (REQ-LIB-003).
   */
  scanUnscanned(sources: readonly UnscannedCandidate[]): void
  /** Rescans every source that has access, one after another (REQ-SRC-005). */
  rescanAll(sources: readonly ScanCandidate[]): Promise<void>
  /** Stops a running scan of the source, if any — e.g. before the source is removed (REQ-SRC-004). */
  stopScan(sourceId: string): void
  /** Drops a removed source's state and reloads the song list (REQ-SRC-004). */
  forgetSource(sourceId: string): Promise<void>
}

export interface ScanCandidate {
  id: string
  handle: FileSystemDirectoryHandle
  access: PermissionState
}

export interface UnscannedCandidate {
  id: string
  handle: FileSystemDirectoryHandle
  access: PermissionState
  lastScanAt?: number
}

export interface WorkerLike {
  onmessage: ((event: MessageEvent<ScanMessage>) => void) | null
  /** Fires when the worker script fails to load or throws outside the scan. */
  onerror: ((event: ErrorEvent) => void) | null
  postMessage(message: ScanRequest): void
  terminate(): void
}

export interface LibraryDeps {
  db: LocalTuneDb
  createWorker: () => WorkerLike
  /** Minimum time between song-list refreshes while a scan runs. */
  refreshIntervalMs?: number
}

/**
 * @requirement REQ-LIB-001
 * @requirement REQ-LIB-003
 * @requirement REQ-SRC-004
 * @requirement REQ-SRC-005
 * @requirement REQ-TAG-001
 * @see docs/srs/02-library.md
 * @see docs/srs/01-source.md
 */
export function createLibraryStore(deps: LibraryDeps) {
  return createStore<LibraryState>()((set, get) => {
    const update = (sourceId: string, change: Partial<SourceLibrary>) => {
      const current = get().bySource[sourceId] ?? { songCount: 0 }
      set({ bySource: { ...get().bySource, [sourceId]: { ...current, ...change } } })
    }

    const catchUpTried = new Set<string>()
    /** Stops the running scan of a source and settles its promise, without touching the state. */
    const stoppers = new Map<string, () => void>()

    // While scanning, refresh the song list now and then so a long first scan fills in gradually.
    let lastRefresh = 0
    const refreshDuringScan = () => {
      const now = Date.now()
      if (now - lastRefresh < (deps.refreshIntervalMs ?? 2000)) return
      lastRefresh = now
      void get().loadSongs()
    }

    return {
      bySource: {},
      songs: [],
      songById: new Map(),
      songsLoaded: false,

      async loadSongs() {
        const songs = await deps.db.songs.toArray()
        set({ songs, songById: new Map(songs.map((song) => [song.id, song])), songsLoaded: true })
      },

      // A new array and map, so albums, artists and every list using them update without a full reload.
      updateSong(song) {
        if (!get().songById.has(song.id)) return
        set({
          songs: get().songs.map((s) => (s.id === song.id ? song : s)),
          songById: new Map(get().songById).set(song.id, song),
        })
      },

      scanUnscanned(sources) {
        for (const source of sources) {
          if (source.access !== 'granted' || source.lastScanAt || catchUpTried.has(source.id)) continue
          if (get().bySource[source.id]?.scanning) continue
          catchUpTried.add(source.id)
          void get().scanSource(source.id, source.handle)
        }
      },

      async loadCounts() {
        const sourceIds = (await deps.db.songs.orderBy('sourceId').uniqueKeys()) as string[]
        const counts = await Promise.all(
          sourceIds.map(async (id) => [id, await deps.db.songs.where('sourceId').equals(id).count()] as const),
        )
        const bySource = { ...get().bySource }
        for (const [id, songCount] of counts) bySource[id] = { ...bySource[id], songCount }
        set({ bySource })
      },

      scanSource(sourceId, handle) {
        if (get().bySource[sourceId]?.scanning) return Promise.resolve()
        update(sourceId, { scanning: { filesSeen: 0, songsFound: 0, skipped: 0 }, error: undefined })

        return new Promise<void>((resolve) => {
          const worker = deps.createWorker()
          let stopped = false
          stoppers.set(sourceId, () => {
            stopped = true
            worker.terminate()
            resolve()
          })
          const finish = async (change: Partial<SourceLibrary>) => {
            if (stopped) return
            stoppers.delete(sourceId)
            worker.terminate()
            const songCount = await deps.db.songs.where('sourceId').equals(sourceId).count()
            await get().loadSongs()
            // Last, so the scan only looks finished once the song list and count are both up to date.
            update(sourceId, { ...change, songCount, scanning: undefined })
            resolve()
          }
          worker.onmessage = ({ data }) => {
            if (data.type === 'progress') {
              update(sourceId, { scanning: progressOf(data) })
              refreshDuringScan()
            }
            else if (data.type === 'done') void finish({ lastScan: resultOf(data) })
            else void finish({ error: data.message })
          }
          worker.onerror = (event) => {
            event.preventDefault()
            void finish({ error: event.message || 'the scanner stopped unexpectedly' })
          }
          worker.postMessage({ sourceId, handle })
        })
      },

      async rescanAll(sources) {
        for (const source of sources) {
          if (source.access === 'granted') await get().scanSource(source.id, source.handle)
        }
      },

      stopScan(sourceId) {
        stoppers.get(sourceId)?.()
        stoppers.delete(sourceId)
      },

      async forgetSource(sourceId) {
        get().stopScan(sourceId)
        const bySource = { ...get().bySource }
        delete bySource[sourceId]
        set({ bySource })
        await get().loadSongs()
      },
    }
  })
}

const progressOf = ({ filesSeen, songsFound, skipped }: ScanProgress): ScanProgress => ({ filesSeen, songsFound, skipped })
const resultOf = (r: ScanResult): ScanResult => ({
  ...progressOf(r),
  added: r.added,
  updated: r.updated,
  removed: r.removed,
  rescan: r.rescan,
})

export const libraryStore = createLibraryStore({
  db,
  createWorker: () => new Worker(new URL('../../workers/scan.worker.ts', import.meta.url), { type: 'module' }),
})

export function useLibrary<T>(selector: (state: LibraryState) => T): T {
  return useStore(libraryStore, selector)
}

// Albums and artists are derived from the song list, once per change of it, and shared by every view.
let grouped:
  | { songs: SongRecord[]; albums: Album[]; albumByKey: ReadonlyMap<string, Album>; artists: Artist[] }
  | undefined
function groupedLibrary(songs: SongRecord[]) {
  if (grouped?.songs !== songs) {
    const albums = groupAlbums(songs)
    grouped = { songs, albums, albumByKey: new Map(albums.map((a) => [a.key, a])), artists: groupArtists(albums) }
  }
  return grouped
}

/** Every album, sorted by name (REQ-LIB-005). */
export const useAlbums = (): Album[] => groupedLibrary(useLibrary((s) => s.songs)).albums

/** Every album by its key. */
export const useAlbumByKey = (): ReadonlyMap<string, Album> => groupedLibrary(useLibrary((s) => s.songs)).albumByKey

/** Every artist, sorted by name (REQ-LIB-006). */
export const useArtists = (): Artist[] => groupedLibrary(useLibrary((s) => s.songs)).artists
