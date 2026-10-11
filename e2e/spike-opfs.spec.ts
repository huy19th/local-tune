// Spike S1: can OPFS stand in for a user-picked folder in E2E tests?
// Checks every File System Access API feature phases 1–2 rely on, using OPFS handles.
import { expect, test } from '@playwright/test'
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { copyFolderToOpfs, FIXTURE_LIBRARY } from './helpers/opfs'

const DIR = 'spike-s1'

test.describe('Spike S1: OPFS test harness', () => {
  let expectedFiles: string[]

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    expectedFiles = await copyFolderToOpfs(page, FIXTURE_LIBRARY, DIR)
  })

  test('walks the folder recursively, including Unicode names, and reads files', async ({ page }) => {
    const found = await page.evaluate(async (dirName) => {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(dirName)
      const out: { path: string; size: number }[] = []
      async function walk(dir: FileSystemDirectoryHandle, prefix: string) {
        for await (const [name, handle] of dir.entries()) {
          if (handle.kind === 'directory') await walk(handle, `${prefix}${name}/`)
          else out.push({ path: `${prefix}${name}`, size: (await handle.getFile()).size })
        }
      }
      await walk(root, '')
      return out
    }, DIR)

    expect(found.map((f) => f.path).sort()).toEqual([...expectedFiles].sort())
    for (const { path, size } of found) expect(size).toBe(statSync(join(FIXTURE_LIBRARY, path)).size)
  })

  test('reports permission as granted (no prompt path to test)', async ({ page }) => {
    const states = await page.evaluate(async (dirName) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(dirName)
      return {
        hasQuery: typeof dir.queryPermission === 'function',
        read: await dir.queryPermission?.({ mode: 'read' }),
        readwrite: await dir.queryPermission?.({ mode: 'readwrite' }),
      }
    }, DIR)
    expect(states).toEqual({ hasQuery: true, read: 'granted', readwrite: 'granted' })
  })

  test('a handle stored in IndexedDB survives a reload and still works', async ({ page }) => {
    await page.evaluate(async (dirName) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(dirName)
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('spike-s1', 1)
        req.onupgradeneeded = () => req.result.createObjectStore('handles')
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('handles', 'readwrite')
        tx.objectStore('handles').put(dir, 'music')
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
      db.close()
    }, DIR)

    await page.reload()

    const result = await page.evaluate(async (dirName) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('spike-s1', 1)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      const stored = await new Promise<FileSystemDirectoryHandle>((resolve, reject) => {
        const req = db.transaction('handles').objectStore('handles').get('music')
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      db.close()
      const fresh = await (await navigator.storage.getDirectory()).getDirectoryHandle(dirName)
      const file = await (await stored.getFileHandle('LOUD.MP3')).getFile()
      return { kind: stored.kind, name: stored.name, same: await stored.isSameEntry(fresh), size: file.size }
    }, DIR)

    expect(result).toEqual({
      kind: 'directory',
      name: DIR,
      same: true,
      size: statSync(join(FIXTURE_LIBRARY, 'LOUD.MP3')).size,
    })
  })

  test('a directory handle can be posted to a worker, which can walk it', async ({ page }) => {
    const count = await page.evaluate(async (dirName) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(dirName)
      const source = `
        async function walk(dir) {
          let n = 0
          for await (const handle of dir.values()) n += handle.kind === 'directory' ? await walk(handle) : 1
          return n
        }
        onmessage = async (e) => postMessage(await walk(e.data))
      `
      const worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })))
      const n = await new Promise<number>((resolve) => {
        worker.onmessage = (e) => resolve(e.data)
        worker.postMessage(dir)
      })
      worker.terminate()
      return n
    }, DIR)
    expect(count).toBe(expectedFiles.length)
  })

  test('createWritable replaces a file only on close()', async ({ page }) => {
    const result = await page.evaluate(async (dirName) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(dirName)
      const handle = await dir.getFileHandle('LOUD.MP3')
      const before = (await handle.getFile()).size
      const writable = await handle.createWritable()
      await writable.write(new Uint8Array([1, 2, 3]))
      const duringWrite = (await handle.getFile()).size
      await writable.abort()
      const afterAbort = (await handle.getFile()).size
      const writable2 = await handle.createWritable()
      await writable2.write(new Uint8Array([1, 2, 3]))
      await writable2.close()
      const afterClose = (await handle.getFile()).size
      return { before, duringWrite, afterAbort, afterClose }
    }, DIR)
    expect(result.duringWrite).toBe(result.before)
    expect(result.afterAbort).toBe(result.before)
    expect(result.afterClose).toBe(3)
  })
})
