import { afterEach, describe, expect, it } from 'vitest'
import { createDb, type LocalTuneDb, type SourceRecord } from '../../db/schema'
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
