import { expect, type Page } from '@playwright/test'
import { installFsStubs, pickFolder } from './fs-stubs'
import { copyFolderToOpfs, FIXTURE_LIBRARY } from './opfs'

export const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
export const songList = (page: Page) => page.getByRole('list', { name: 'Songs' })
export const nowPlaying = (page: Page) => page.getByTestId('now-playing-title')
export const player = (page: Page) => page.getByRole('contentinfo', { name: 'Player' })

/** Adds the fixture library as "My Music" and waits for its scan. */
export async function addFixtureLibrary(page: Page) {
  await installFsStubs(page)
  await page.goto('/')
  await copyFolderToOpfs(page, FIXTURE_LIBRARY, 'My Music')
  await pickFolder(page, 'My Music')
  await page.getByRole('button', { name: 'Choose music folder' }).click()
  await expect(page.getByRole('list', { name: 'Music sources' })).toContainText('9 songs', { timeout: 20_000 })
}

/** Fixture songs are ~1 s long; slow playback 10× so a song stays current while the test acts. */
export async function slowDown(page: Page) {
  await page.evaluate(() => {
    const audio = document.querySelector('audio')!
    audio.defaultPlaybackRate = 0.1
    audio.playbackRate = 0.1
    audio.addEventListener('loadstart', () => (audio.playbackRate = 0.1))
  })
}

/** Inserts a song ID into a stored playlist, e.g. one that is no longer in the library. Reload to see it. */
export async function insertIntoPlaylist(page: Page, playlistName: string, index: number, songId: string) {
  await page.evaluate(
    ([name, index, songId]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('local-tune')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('playlists', 'readwrite')
          const store = tx.objectStore('playlists')
          const all = store.getAll()
          all.onsuccess = () => {
            const playlist = all.result.find((p: { name: string }) => p.name === name)
            playlist.songIds.splice(index, 0, songId)
            store.put(playlist)
          }
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
    [playlistName, index, songId] as const,
  )
}

/** Adds a record to a table of the app's IndexedDB. */
export async function putRecord(page: Page, table: string, record: Record<string, unknown>) {
  await page.evaluate(
    ([table, record]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('local-tune')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction(table, 'readwrite')
          tx.objectStore(table).put(record)
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
    [table, record] as const,
  )
}

/** Every record of a table in the app's IndexedDB. */
export async function readTable<T = Record<string, unknown>>(page: Page, table: string): Promise<T[]> {
  return page.evaluate(
    (table) =>
      new Promise<T[]>((resolve, reject) => {
        const open = indexedDB.open('local-tune')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const all = open.result.transaction(table, 'readonly').objectStore(table).getAll()
          all.onsuccess = () => {
            open.result.close()
            resolve(all.result as T[])
          }
          all.onerror = () => reject(all.error)
        }
      }),
    table,
  )
}

/**
 * Stored playlists by name, with their songs' file names. Poll it before a reload: the UI updates first and
 * writes right after, so a test can reload before IndexedDB has committed.
 */
export async function storedPlaylists(page: Page) {
  const playlists = await readTable<{ name: string; songIds: string[] }>(page, 'playlists')
  // Song IDs end with the file path; keep the file names, which tests know.
  return playlists
    .map((p) => ({ name: p.name, files: p.songIds.map((id) => id.slice(id.lastIndexOf('/') + 1)) }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Shows every extra player button (REQ-UI-025: Speed and Sleep timer are hidden by default), once per test, before
 * the first page load: a test can still hide one and reload.
 */
export async function showAllPlayerButtons(page: Page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('buttons-set')) return
    sessionStorage.setItem('buttons-set', '1')
    localStorage.setItem('local-tune:button-speed', 'true')
    localStorage.setItem('local-tune:button-sleep-timer', 'true')
  })
}
