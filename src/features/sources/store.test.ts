import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SourceRecord } from '../../db/schema'
import type { AccessState } from '../../platform/permissions'
import type { SourceRepo } from './repo'
import { createSourcesStore, type SourcesDeps } from './store'

/** A fake folder handle; two handles with the same path are the "same entry". */
function folder(path: string) {
  return {
    kind: 'directory',
    name: path.split('/').pop()!,
    path,
    isSameEntry: async (other: { path?: string }) => other.path === path,
  } as unknown as FileSystemDirectoryHandle
}

function memoryRepo(initial: SourceRecord[] = []): SourceRepo & { records: SourceRecord[] } {
  const records = [...initial]
  return {
    records,
    list: async () => [...records].sort((a, b) => a.order - b.order),
    add: async (r) => {
      records.push(r)
    },
    replaceHandle: async (id, handle) => {
      const r = records.find((x) => x.id === id)!
      r.handle = handle
    },
    remove: async (id) => {
      records.splice(records.findIndex((x) => x.id === id), 1)
    },
  }
}

/** Permission per folder path; requestAccess turns 'prompt' into `requestResult`. */
function permissions() {
  const state = new Map<string, AccessState>()
  const perms = {
    state,
    requestResult: 'granted' as AccessState,
    requestThrowsAfter: Infinity,
    requests: 0,
    of: (h: FileSystemHandle) => state.get((h as unknown as { path: string }).path) ?? 'granted',
    query: async (h: FileSystemHandle) => perms.of(h),
    request: async (h: FileSystemHandle) => {
      if (perms.requests >= perms.requestThrowsAfter) throw new DOMException('No user gesture', 'SecurityError')
      perms.requests++
      const path = (h as unknown as { path: string }).path
      if (state.get(path) !== 'granted') state.set(path, perms.requestResult)
      return state.get(path)!
    },
  }
  return perms
}

function setup(initial: SourceRecord[] = [], extra: Partial<SourcesDeps> = {}) {
  const repo = memoryRepo(initial)
  const perms = permissions()
  const picks: (FileSystemDirectoryHandle | null | Error)[] = []
  let id = 0
  const deps: SourcesDeps = {
    repo,
    pickDirectory: async () => {
      const next = picks.shift()
      if (next instanceof Error) throw next
      return next ?? null
    },
    queryAccess: (h) => perms.query(h),
    requestAccess: (h) => perms.request(h),
    newId: () => `id-${++id}`,
    now: () => 1000,
    ...extra,
  }
  return { store: createSourcesStore(deps), repo, perms, picks }
}

const record = (path: string, order: number): SourceRecord => ({
  id: `stored-${order}`,
  name: path.split('/').pop()!,
  handle: folder(path),
  order,
  addedAt: 1,
})

describe('REQ-SRC-001: add a folder as music source', () => {
  let ctx: ReturnType<typeof setup>
  beforeEach(async () => {
    ctx = setup()
    await ctx.store.getState().load()
  })

  it('adds the picked folder with its name, and stores it', async () => {
    ctx.picks.push(folder('/music/Jazz'))
    await ctx.store.getState().addFolder()
    expect(ctx.store.getState().sources).toMatchObject([{ name: 'Jazz', access: 'granted', order: 0 }])
    expect(ctx.repo.records).toHaveLength(1)
  })

  it('can add more than one folder, in order', async () => {
    ctx.picks.push(folder('/music/Jazz'), folder('/music/Rock'))
    await ctx.store.getState().addFolder()
    await ctx.store.getState().addFolder()
    expect(ctx.store.getState().sources.map((s) => [s.name, s.order])).toEqual([
      ['Jazz', 0],
      ['Rock', 1],
    ])
  })

  it('does not add the same folder twice, and says so', async () => {
    ctx.picks.push(folder('/music/Jazz'), folder('/music/Jazz'))
    await ctx.store.getState().addFolder()
    await ctx.store.getState().addFolder()
    expect(ctx.store.getState().sources).toHaveLength(1)
    expect(ctx.repo.records).toHaveLength(1)
    expect(ctx.store.getState().notice).toEqual({ kind: 'info', text: '“Jazz” is already in your music sources.' })
  })

  it('treats a folder with the same name but a different path as a new source', async () => {
    ctx.picks.push(folder('/a/Music'), folder('/b/Music'))
    await ctx.store.getState().addFolder()
    await ctx.store.getState().addFolder()
    expect(ctx.store.getState().sources).toHaveLength(2)
  })

  it('starts a scan of a newly added folder, but not of a duplicate (REQ-LIB-001)', async () => {
    const added: string[] = []
    const { store, picks } = setup([], { onSourceAdded: (s) => added.push(s.name) })
    await store.getState().load()
    picks.push(folder('/music/Jazz'), folder('/music/Jazz'))
    await store.getState().addFolder()
    await store.getState().addFolder()
    expect(added).toEqual(['Jazz'])
  })

  it('changes nothing and shows nothing when the picker is cancelled', async () => {
    ctx.picks.push(null)
    await ctx.store.getState().addFolder()
    expect(ctx.store.getState().sources).toEqual([])
    expect(ctx.store.getState().notice).toBeNull()
  })

  it('shows an error when the picker fails for another reason', async () => {
    ctx.picks.push(new Error('blocked'))
    await ctx.store.getState().addFolder()
    expect(ctx.store.getState().notice).toEqual({ kind: 'error', text: "Couldn't open the folder picker: blocked" })
  })
})

describe('REQ-SRC-002: remember the list of added folders', () => {
  it('loads stored folders in their saved order', async () => {
    const { store } = setup([record('/m/B', 1), record('/m/A', 0), record('/m/C', 2)])
    await store.getState().load()
    expect(store.getState().status).toBe('ready')
    expect(store.getState().sources.map((s) => s.name)).toEqual(['A', 'B', 'C'])
  })

  it('starts with an empty list when stored data cannot be read', async () => {
    const { store, repo } = setup()
    repo.list = async () => {
      throw new Error('corrupt')
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await store.getState().load()
    expect(store.getState()).toMatchObject({ status: 'ready', sources: [] })
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('adds new folders after the highest stored order', async () => {
    const { store, picks } = setup([record('/m/A', 0), record('/m/B', 5)])
    await store.getState().load()
    picks.push(folder('/m/C'))
    await store.getState().addFolder()
    expect(store.getState().sources.at(-1)).toMatchObject({ name: 'C', order: 6 })
  })
})

describe('REQ-SRC-003: restore folder permission', () => {
  it('checks each stored folder on load and reports its access state', async () => {
    const { store, perms } = setup([record('/m/A', 0), record('/m/B', 1), record('/m/C', 2)])
    perms.state.set('/m/B', 'prompt')
    perms.state.set('/m/C', 'denied')
    await store.getState().load()
    expect(store.getState().sources.map((s) => s.access)).toEqual(['granted', 'prompt', 'denied'])
    expect(perms.requests).toBe(0) // never prompts on load
  })

  it('restores access to every folder that needs it in one call', async () => {
    const { store, perms } = setup([record('/m/A', 0), record('/m/B', 1), record('/m/C', 2)])
    perms.state.set('/m/A', 'prompt')
    perms.state.set('/m/C', 'prompt')
    await store.getState().load()
    await store.getState().restoreAccess()
    expect(store.getState().sources.map((s) => s.access)).toEqual(['granted', 'granted', 'granted'])
    expect(perms.requests).toBe(2)
  })

  it('does not prompt again for folders another prompt already granted', async () => {
    const { store, perms } = setup([record('/m/A', 0), record('/m/B', 1)])
    perms.state.set('/m/A', 'prompt')
    perms.state.set('/m/B', 'prompt')
    await store.getState().load()
    // Like Chrome's restore prompt: granting one folder grants both.
    perms.request = async () => {
      perms.requests++
      perms.state.set('/m/A', 'granted')
      perms.state.set('/m/B', 'granted')
      return 'granted'
    }
    await store.getState().restoreAccess()
    expect(perms.requests).toBe(1)
    expect(store.getState().sources.every((s) => s.access === 'granted')).toBe(true)
  })

  it('keeps a denied folder in the list as denied, and can retry it', async () => {
    const { store, perms } = setup([record('/m/A', 0)])
    perms.state.set('/m/A', 'prompt')
    perms.requestResult = 'denied'
    await store.getState().load()
    await store.getState().restoreAccess()
    expect(store.getState().sources).toMatchObject([{ name: 'A', access: 'denied' }])

    perms.requestResult = 'granted'
    perms.state.set('/m/A', 'prompt')
    await store.getState().restoreAccess(['stored-0'])
    expect(store.getState().sources).toMatchObject([{ name: 'A', access: 'granted' }])
  })

  it('asks the user to click again when the browser blocks further prompts', async () => {
    const { store, perms } = setup([record('/m/A', 0), record('/m/B', 1)])
    perms.state.set('/m/A', 'prompt')
    perms.state.set('/m/B', 'prompt')
    perms.requestThrowsAfter = 1
    await store.getState().load()
    await store.getState().restoreAccess()
    expect(store.getState().sources.map((s) => s.access)).toEqual(['granted', 'prompt'])
    expect(store.getState().notice?.text).toBe('Click “Restore access” again for the remaining folders.')
  })

  it('re-picking a folder that needs access restores it instead of adding a duplicate', async () => {
    const { store, perms, picks, repo } = setup([record('/m/A', 0)])
    perms.state.set('/m/A', 'prompt')
    await store.getState().load()
    perms.state.set('/m/A', 'granted') // the picker grants read access
    const picked = folder('/m/A')
    picks.push(picked)
    await store.getState().addFolder()
    expect(store.getState().sources).toHaveLength(1)
    expect(store.getState().sources[0]).toMatchObject({ access: 'granted', handle: picked })
    expect(repo.records[0]!.handle).toBe(picked)
    expect(store.getState().notice?.text).toBe('Access to “A” restored.')
  })
})

describe('REQ-SRC-004: remove a music source', () => {
  it('stops its scan, deletes it, then lets the other stores refresh', async () => {
    const calls: string[] = []
    const { store, repo } = setup([record('/m/A', 0), record('/m/B', 1)], {
      onRemoving: (s) => calls.push(`stop ${s.name} (stored: ${repo.records.length})`),
      onSourceRemoved: (s) => {
        calls.push(`removed ${s.name} (stored: ${repo.records.length})`)
      },
    })
    await store.getState().load()
    expect(await store.getState().removeSource('stored-0')).toBe(true)
    expect(store.getState().sources.map((s) => s.name)).toEqual(['B'])
    expect(repo.records.map((r) => r.name)).toEqual(['B'])
    expect(calls).toEqual(['stop A (stored: 2)', 'removed A (stored: 1)'])
  })

  it('can remove a folder whose access was denied (REQ-SRC-003)', async () => {
    const { store, perms } = setup([record('/m/A', 0)])
    perms.state.set('/m/A', 'denied')
    await store.getState().load()
    await store.getState().removeSource('stored-0')
    expect(store.getState().sources).toEqual([])
  })

  it('keeps the source and shows an error when it cannot be deleted', async () => {
    const removed = vi.fn()
    const { store, repo } = setup([record('/m/A', 0)], { onSourceRemoved: removed })
    repo.remove = async () => {
      throw new Error('disk full')
    }
    await store.getState().load()
    expect(await store.getState().removeSource('stored-0')).toBe(false)
    expect(store.getState().sources).toHaveLength(1)
    expect(store.getState().notice).toEqual({ kind: 'error', text: "Couldn't remove “A”: disk full" })
    expect(removed).not.toHaveBeenCalled()
  })
})
