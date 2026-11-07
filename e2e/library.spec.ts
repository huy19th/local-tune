import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { installFsStubs, pickFolder } from './helpers/fs-stubs'
import { copyFolderToOpfs, FIXTURE_LIBRARY } from './helpers/opfs'

const expected: Record<string, Record<string, unknown>> = JSON.parse(
  readFileSync(join(FIXTURE_LIBRARY, '..', 'expected.json'), 'utf8'),
)

interface StoredSong {
  relPath: string
  title: string
  artist: string
  album: string
  albumArtist?: string
  track?: number
  year?: number
  coverId?: string
  duration?: number
}

/** Reads a table of the app's IndexedDB database directly. */
async function readTable<T>(page: Page, table: string): Promise<T[]> {
  return page.evaluate(
    (name) =>
      new Promise<T[]>((resolve, reject) => {
        const open = indexedDB.open('local-tune')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const req = open.result.transaction(name).objectStore(name).getAll()
          req.onsuccess = () => {
            open.result.close()
            resolve(req.result as T[])
          }
          req.onerror = () => reject(req.error)
        }
      }),
    table,
  )
}

const sourceItem = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Music sources' }).getByRole('listitem').filter({ hasText: name })

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
  await page.goto('/')
  await copyFolderToOpfs(page, FIXTURE_LIBRARY, 'My Music')
})

test('REQ-LIB-001..003: adding a folder scans it into the cached library index', async ({ page }) => {
  await pickFolder(page, 'My Music')
  await page.getByRole('button', { name: 'Choose music folder' }).click()

  // REQ-LIB-001: 9 songs found, the corrupt mp3 reported, notes.txt silently ignored.
  // (Generous timeout: on a cold dev server the worker's first load includes dependency optimization.)
  await expect(sourceItem(page, 'My Music')).toContainText("9 songs · 1 file couldn't be read", { timeout: 20_000 })

  // REQ-LIB-002: metadata read in the browser matches the fixture manifest.
  const songs = await readTable<StoredSong>(page, 'songs')
  expect(songs.map((s) => s.relPath).sort()).toEqual(Object.keys(expected).sort())
  for (const song of songs) {
    const e = expected[song.relPath]!
    expect(song.title, song.relPath).toBe(e.title ?? song.relPath.split('/').pop()!.replace(/\.[^.]+$/, ''))
    expect(song.artist, song.relPath).toBe(e.artist ?? 'Unknown Artist')
    expect(song.album, song.relPath).toBe(e.album ?? 'Unknown Album')
    expect(song.track ?? null, song.relPath).toBe(e.track)
    expect(song.year ?? null, song.relPath).toBe(e.year)
    expect(Boolean(song.coverId), song.relPath).toBe(e.hasCover)
    expect(song.duration, song.relPath).toBeCloseTo(e.duration as number, 0)
  }

  // REQ-LIB-003: one cover stored for the three songs that share it.
  expect(await readTable(page, 'covers')).toHaveLength(1)

  // REQ-LIB-003: after a reload the count comes from the cache — no rescan.
  await page.reload()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Sources' }).click()
  await expect(sourceItem(page, 'My Music')).toContainText('9 songs')
  await expect(sourceItem(page, 'My Music')).not.toContainText('Scanning')
  await expect(sourceItem(page, 'My Music')).not.toContainText("couldn't be read") // only shown after a scan
})

test('REQ-LIB-003: a folder that never finished a scan is scanned on startup', async ({ page }) => {
  // Like a folder added before scanning existed, or a scan cut short by closing the page:
  // the source is stored, but has no lastScanAt and no songs.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('local-tune')
        open.onerror = () => reject(open.error)
        open.onsuccess = async () => {
          const handle = await (await navigator.storage.getDirectory()).getDirectoryHandle('My Music')
          const tx = open.result.transaction('sources', 'readwrite')
          tx.objectStore('sources').put({ id: 'old-source', name: 'My Music', handle, order: 0, addedAt: 1 })
          tx.oncomplete = () => (open.result.close(), resolve())
          tx.onerror = () => reject(tx.error)
        }
      }),
  )

  await page.reload()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Sources' }).click()
  await expect(sourceItem(page, 'My Music')).toContainText("9 songs · 1 file couldn't be read", { timeout: 20_000 })

  // Fully scanned now: the next startup uses the cache and does not scan again.
  const sources = await readTable<{ id: string; lastScanAt?: number }>(page, 'sources')
  expect(sources[0]?.lastScanAt).toEqual(expect.any(Number))
  await page.reload()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Sources' }).click()
  await expect(sourceItem(page, 'My Music')).toContainText('9 songs')
  await expect(sourceItem(page, 'My Music')).not.toContainText("couldn't be read") // shown only after a scan
})

test('REQ-LIB-001: a new music folder is scanned in place of the old one (REQ-SRC-007)', async ({ page }) => {
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    await root.getDirectoryHandle('Empty', { create: true })
  })
  await pickFolder(page, 'My Music')
  await page.getByRole('button', { name: 'Choose music folder' }).click()
  await expect(sourceItem(page, 'My Music')).toContainText('9 songs', { timeout: 20_000 })

  await pickFolder(page, 'Empty')
  await page.getByRole('button', { name: 'Change folder' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Change folder' }).click()
  await expect(sourceItem(page, 'Empty')).toContainText('0 songs · rescanned: 9 removed', { timeout: 20_000 })
  await expect(sourceItem(page, 'My Music')).toHaveCount(0)
  expect(await readTable(page, 'songs')).toHaveLength(0)
})
