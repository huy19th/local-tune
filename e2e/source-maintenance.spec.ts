import { expect, test, type Page } from '@playwright/test'
import { pickFolder, setPermission } from './helpers/fs-stubs'
import { copyFolderToOpfs, FIXTURE_LIBRARY } from './helpers/opfs'
import { addFixtureLibrary, nav, putRecord, readTable, songList } from './helpers/setup'

const sourceItem = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Music sources' }).getByRole('listitem').filter({ hasText: name })

const openSources = (page: Page) => nav(page).getByRole('button', { name: 'Sources' }).click()

async function sourceIdOf(page: Page, name: string): Promise<string> {
  const sources = await readTable<{ id: string; name: string }>(page, 'sources')
  return sources.find((s) => s.name === name)!.id
}

/** Changes files in an OPFS folder, like the user editing their music folder outside the app. */
async function editFolder(page: Page, folder: string, change: { delete?: string[]; copy?: [from: string, to: string][] }) {
  await page.evaluate(
    async ({ folder, change }) => {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder)
      const resolve = async (path: string, create = false) => {
        const parts = path.split('/')
        const name = parts.pop()!
        let dir = root
        for (const part of parts) dir = await dir.getDirectoryHandle(part, { create })
        return { dir, name }
      }
      for (const [from, to] of change.copy ?? []) {
        const source = await resolve(from)
        const bytes = await (await (await source.dir.getFileHandle(source.name)).getFile()).arrayBuffer()
        const target = await resolve(to, true)
        const writable = await (await target.dir.getFileHandle(target.name, { create: true })).createWritable()
        await writable.write(bytes)
        await writable.close()
      }
      for (const path of change.delete ?? []) {
        const { dir, name } = await resolve(path)
        await dir.removeEntry(name)
      }
    },
    { folder, change },
  )
}

async function opfsFileCount(page: Page, folder: string): Promise<number> {
  return page.evaluate(async (folder) => {
    const count = async (dir: FileSystemDirectoryHandle): Promise<number> => {
      let n = 0
      for await (const [, handle] of dir.entries()) n += handle.kind === 'file' ? 1 : await count(handle)
      return n
    }
    return count(await (await navigator.storage.getDirectory()).getDirectoryHandle(folder))
  }, folder)
}

const SUNRISE = 'The Test Tones/First Light/01 - Sunrise.mp3'
const NOON = 'The Test Tones/First Light/03 - Noon.flac'

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page) // "My Music", 9 songs
})

test.describe('REQ-SRC-004: remove a music source', () => {
  test('asks first, then removes its songs, covers, favorites and playlist entries — not its files', async ({ page }) => {
    await copyFolderToOpfs(page, FIXTURE_LIBRARY, 'Other Music')
    await pickFolder(page, 'Other Music')
    await page.getByRole('button', { name: 'Add folder' }).click()
    await expect(sourceItem(page, 'Other Music')).toContainText('9 songs', { timeout: 20_000 })

    const mine = await sourceIdOf(page, 'My Music')
    const other = await sourceIdOf(page, 'Other Music')
    await putRecord(page, 'favorites', { songId: `${mine}:${NOON}`, addedAt: 1 })
    await putRecord(page, 'favorites', { songId: `${other}:${SUNRISE}`, addedAt: 2 })
    await putRecord(page, 'playlists', {
      id: 'p1',
      name: 'Mix',
      createdAt: 1,
      updatedAt: 1,
      songIds: [`${mine}:${SUNRISE}`, `${other}:${NOON}`, `${mine}:${NOON}`],
    })
    await page.reload()
    await openSources(page)

    // Cancel changes nothing.
    await sourceItem(page, 'My Music').getByRole('button', { name: 'Remove My Music' }).click()
    const dialog = page.getByRole('dialog', { name: 'Remove “My Music”?' })
    await expect(dialog).toContainText('Its 9 songs leave your library and are taken out of your favorites and playlists.')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(sourceItem(page, 'My Music')).toHaveCount(1)

    await sourceItem(page, 'My Music').getByRole('button', { name: 'Remove My Music' }).click()
    await dialog.getByRole('button', { name: 'Remove' }).click()
    await expect(page.getByText('Removed “My Music”.')).toBeVisible()
    await expect(sourceItem(page, 'My Music')).toHaveCount(0)
    await expect(sourceItem(page, 'Other Music')).toContainText('9 songs')

    const songs = await readTable<{ sourceId: string }>(page, 'songs')
    expect(songs).toHaveLength(9)
    expect(songs.every((s) => s.sourceId === other)).toBe(true)
    expect(await readTable(page, 'covers')).toHaveLength(1) // still used by the other folder's songs
    expect((await readTable<{ songId: string }>(page, 'favorites')).map((f) => f.songId)).toEqual([`${other}:${SUNRISE}`])
    expect((await readTable<{ songIds: string[] }>(page, 'playlists'))[0]!.songIds).toEqual([`${other}:${NOON}`])
    expect((await readTable(page, 'sources')).length).toBe(1)

    // The views follow at once, without a reload.
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await expect(songList(page).getByRole('listitem')).toHaveCount(9)
    await nav(page).getByRole('button', { name: 'Favorites' }).click()
    await expect(page.getByRole('list', { name: 'Favorite songs' }).getByRole('listitem')).toHaveText([/Sunrise/])
    await expect(page.getByText(/no longer in your library/)).toHaveCount(0)

    // Files on disk are untouched.
    expect(await opfsFileCount(page, 'My Music')).toBe(11)
  })

  test('removing the last folder brings back the welcome screen; covers go too', async ({ page }) => {
    await openSources(page)
    await sourceItem(page, 'My Music').getByRole('button', { name: 'Remove My Music' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
    await expect(page.getByRole('button', { name: 'Choose music folder' })).toBeVisible()
    expect(await readTable(page, 'songs')).toHaveLength(0)
    expect(await readTable(page, 'covers')).toHaveLength(0)
  })

  test('a folder whose access was denied can be removed (REQ-SRC-003)', async ({ page }) => {
    await setPermission(page, 'My Music', 'denied')
    await page.reload()
    await openSources(page)
    await expect(sourceItem(page, 'My Music')).toContainText('Access denied')
    await sourceItem(page, 'My Music').getByRole('button', { name: 'Remove My Music' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
    await expect(page.getByRole('button', { name: 'Choose music folder' })).toBeVisible()
    expect(await readTable(page, 'songs')).toHaveLength(0)
  })
})

test.describe('REQ-SRC-005: rescan a music source', () => {
  test('picks up new, changed and deleted files, and keeps favorites of unchanged songs', async ({ page }) => {
    const mine = await sourceIdOf(page, 'My Music')
    await putRecord(page, 'favorites', { songId: `${mine}:${SUNRISE}`, addedAt: 1 })
    const before = await readTable<{ id: string; addedAt: number }>(page, 'songs')

    await editFolder(page, 'My Music', {
      copy: [
        ['LOUD.MP3', 'New/loud copy.mp3'], // new
        ['LOUD.MP3', 'Unicode/mua-thu.mp3'], // changed: other content under the same name
      ],
      delete: ['Untagged/no tags at all.flac'],
    })
    await page.reload()
    await openSources(page)
    await sourceItem(page, 'My Music').getByRole('button', { name: 'Rescan My Music' }).click()
    await expect(sourceItem(page, 'My Music')).toContainText('9 songs · 1 file couldn\'t be read · rescanned: 1 new, 1 changed, 1 removed', {
      timeout: 20_000,
    })

    const after = await readTable<{ id: string; relPath: string; title: string; addedAt: number }>(page, 'songs')
    const paths = after.map((s) => s.relPath)
    expect(paths).toContain('New/loud copy.mp3')
    expect(paths).not.toContain('Untagged/no tags at all.flac')
    expect(after.find((s) => s.relPath === 'Unicode/mua-thu.mp3')?.title).toBe('Upper Case Extension')
    // Unchanged songs keep their identity, date added and favorite.
    const sunrise = after.find((s) => s.relPath === SUNRISE)!
    expect(sunrise.addedAt).toBe(before.find((s) => s.id === sunrise.id)!.addedAt)
    expect(await readTable(page, 'favorites')).toEqual([{ songId: `${mine}:${SUNRISE}`, addedAt: 1 }])

    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await expect(songList(page).getByRole('listitem')).toHaveCount(9)
    await expect(songList(page).getByRole('button', { name: 'Favorite Sunrise' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('"Rescan all" rescans every folder that has access', async ({ page }) => {
    await copyFolderToOpfs(page, FIXTURE_LIBRARY, 'Other Music')
    await pickFolder(page, 'Other Music')
    await page.getByRole('button', { name: 'Add folder' }).click()
    await expect(sourceItem(page, 'Other Music')).toContainText('9 songs', { timeout: 20_000 })
    await editFolder(page, 'Other Music', { delete: [SUNRISE] })

    await page.getByRole('button', { name: 'Rescan all' }).click()
    await expect(sourceItem(page, 'My Music')).toContainText('rescanned: no changes', { timeout: 20_000 })
    await expect(sourceItem(page, 'Other Music')).toContainText('8 songs', { timeout: 20_000 })
    await expect(sourceItem(page, 'Other Music')).toContainText('rescanned: 1 removed')
  })
})
