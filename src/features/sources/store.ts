import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { db } from '../../db/schema'
import { pickDirectory } from '../../platform/fs'
import { queryReadAccess, requestReadAccess, type AccessState } from '../../platform/permissions'
import { favoritesStore } from '../favorites/store'
import { libraryStore } from '../library/store'
import { playlistsStore } from '../playlists/store'
import { dexieSourceRepo, type SourceRepo } from './repo'

export interface Source {
  id: string
  name: string
  handle: FileSystemDirectoryHandle
  order: number
  access: AccessState
  /** When the last complete scan finished; unset if the folder has never been fully scanned. */
  lastScanAt?: number
}

export interface Notice {
  kind: 'info' | 'error'
  text: string
}

export interface SourcesState {
  status: 'loading' | 'ready'
  sources: Source[]
  notice: Notice | null
  /** Loads stored sources and checks their permission (REQ-SRC-002, REQ-SRC-003). */
  load(): Promise<void>
  /** Opens the folder picker and adds the picked folder (REQ-SRC-001). */
  addFolder(): Promise<void>
  /** Asks for access to the given sources, or to every source that lacks it (REQ-SRC-003). Call from a click. */
  restoreAccess(ids?: string[]): Promise<void>
  /**
   * Removes a source: its handle, songs, favorites and playlist entries (REQ-SRC-004). Ask the user first.
   * Resolves to false (with an error notice) if it couldn't be removed.
   */
  removeSource(id: string): Promise<boolean>
  dismissNotice(): void
}

export interface SourcesDeps {
  repo: SourceRepo
  pickDirectory: () => Promise<FileSystemDirectoryHandle | null>
  queryAccess: (handle: FileSystemHandle) => Promise<AccessState>
  requestAccess: (handle: FileSystemHandle) => Promise<AccessState>
  newId: () => string
  now: () => number
  /** Called after a new folder is added — starts its scan (REQ-LIB-001). */
  onSourceAdded?: (source: Source) => void
  /** Called before a source is deleted — stops its scan, so nothing is written for it afterwards. */
  onRemoving?: (source: Source) => void
  /** Called after a source and its data were deleted — refreshes the other stores (REQ-SRC-004). */
  onSourceRemoved?: (source: Source) => Promise<void> | void
}

/**
 * @requirement REQ-SRC-001
 * @requirement REQ-SRC-002
 * @requirement REQ-SRC-003
 * @requirement REQ-SRC-004
 * @see docs/srs/01-source.md
 */
export function createSourcesStore(deps: SourcesDeps) {
  return createStore<SourcesState>()((set, get) => {
    const setAccess = (id: string, access: AccessState) =>
      set({ sources: get().sources.map((s) => (s.id === id ? { ...s, access } : s)) })

    return {
      status: 'loading',
      sources: [],
      notice: null,

      async load() {
        let records
        try {
          records = await deps.repo.list()
        } catch (err) {
          // Stored data is unreadable (e.g. cleared or corrupted): start empty rather than crash.
          console.warn('Could not read stored music sources', err)
          set({ status: 'ready', sources: [] })
          return
        }
        const sources = await Promise.all(
          records.map(async (r) => ({
            id: r.id,
            name: r.name,
            handle: r.handle,
            order: r.order,
            lastScanAt: r.lastScanAt,
            access: await deps.queryAccess(r.handle),
          })),
        )
        set({ status: 'ready', sources })
      },

      async addFolder() {
        let handle: FileSystemDirectoryHandle | null
        try {
          handle = await deps.pickDirectory()
        } catch (err) {
          set({ notice: { kind: 'error', text: `Couldn't open the folder picker: ${(err as Error).message}` } })
          return
        }
        if (!handle) return // Cancelled: change nothing, say nothing.

        for (const existing of get().sources) {
          if (!(await existing.handle.isSameEntry(handle))) continue
          if (existing.access === 'granted') {
            set({ notice: { kind: 'info', text: `“${existing.name}” is already in your music sources.` } })
            return
          }
          // Picking an existing folder again grants access to it — use that to restore access.
          await deps.repo.replaceHandle(existing.id, handle)
          const access = await deps.queryAccess(handle)
          set({
            sources: get().sources.map((s) => (s.id === existing.id ? { ...s, handle, access } : s)),
            notice: { kind: 'info', text: `Access to “${existing.name}” restored.` },
          })
          return
        }

        const order = Math.max(0, ...get().sources.map((s) => s.order + 1))
        const record = { id: deps.newId(), name: handle.name, handle, order, addedAt: deps.now() }
        await deps.repo.add(record)
        const access = await deps.queryAccess(handle)
        const source = { ...record, access }
        set({ sources: [...get().sources, source], notice: null })
        deps.onSourceAdded?.(source)
      },

      async restoreAccess(ids) {
        const targets = get().sources.filter((s) => (ids ? ids.includes(s.id) : s.access !== 'granted'))
        let interrupted = false
        for (const source of targets) {
          // Chrome may grant several folders from one prompt, so skip any that got access meanwhile.
          if ((await deps.queryAccess(source.handle)) === 'granted') {
            setAccess(source.id, 'granted')
            continue
          }
          try {
            setAccess(source.id, await deps.requestAccess(source.handle))
          } catch {
            // No user gesture left (each prompt can use it up): stop and let the user click again.
            interrupted = true
            break
          }
        }
        // Re-check everything: one prompt can change the state of other folders too.
        const sources = await Promise.all(
          get().sources.map(async (s) => ({ ...s, access: await deps.queryAccess(s.handle) })),
        )
        const stillPrompt = sources.filter((s) => s.access === 'prompt').length
        set({
          sources,
          notice:
            interrupted && stillPrompt > 0
              ? { kind: 'info', text: 'Click “Restore access” again for the remaining folders.' }
              : null,
        })
      },

      async removeSource(id) {
        const source = get().sources.find((s) => s.id === id)
        if (!source) return true
        deps.onRemoving?.(source)
        try {
          await deps.repo.remove(id)
        } catch (err) {
          set({ notice: { kind: 'error', text: `Couldn't remove “${source.name}”: ${(err as Error).message}` } })
          return false
        }
        set({ sources: get().sources.filter((s) => s.id !== id), notice: null })
        await deps.onSourceRemoved?.(source)
        return true
      },

      dismissNotice() {
        set({ notice: null })
      },
    }
  })
}

export const sourcesStore = createSourcesStore({
  repo: dexieSourceRepo(db),
  pickDirectory,
  queryAccess: queryReadAccess,
  requestAccess: requestReadAccess,
  newId: () => crypto.randomUUID(),
  now: () => Date.now(),
  onSourceAdded: (source) => void libraryStore.getState().scanSource(source.id, source.handle),
  onRemoving: (source) => libraryStore.getState().stopScan(source.id),
  onSourceRemoved: async (source) => {
    await Promise.all([
      libraryStore.getState().forgetSource(source.id),
      favoritesStore.getState().load(),
      playlistsStore.getState().load(),
    ])
  },
})

export function useSources<T>(selector: (state: SourcesState) => T): T {
  return useStore(sourcesStore, selector)
}
