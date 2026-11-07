import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, insertIntoPlaylist, nav, songList, storedPlaylists } from './helpers/setup'

const playlistList = (page: Page) => page.getByRole('list', { name: 'Playlists', exact: true })
const toast = (page: Page) => page.locator('.toast > span')
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })

async function showPlaylists(page: Page) {
  await nav(page).getByRole('button', { name: 'Playlists', exact: true }).click()
}

async function openPlaylist(page: Page, name: string) {
  await showPlaylists(page)
  await playlistList(page).getByRole('button').filter({ has: page.getByText(name, { exact: true }) }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}

async function createPlaylist(page: Page, name: string) {
  await showPlaylists(page)
  await page.getByRole('button', { name: 'New playlist' }).click()
  await dialog(page, 'New playlist').getByLabel('Name').fill(name)
  await dialog(page, 'New playlist').getByRole('button', { name: 'Create' }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}

async function addSong(page: Page, title: string, playlist: string) {
  await songList(page).getByRole('button', { name: `More options for ${title}` }).click()
  await page.getByRole('menu', { name: `Options for ${title}` }).getByRole('menuitem', { name: 'Add to playlist' }).click()
  await page.getByRole('menu', { name: 'Add to playlist' }).getByRole('menuitem', { name: playlist }).click()
}

type SaveMode = 'save' | 'cancel' | 'fail'

/**
 * Replaces `showSaveFilePicker()` (which Playwright can't drive): it records its options, then saves to an
 * OPFS file named as suggested, cancels, or gives a file whose writing fails. Call after the page loads.
 */
async function stubSavePicker(page: Page, mode: SaveMode) {
  await page.evaluate((mode) => {
    const win = window as unknown as Record<string, unknown>
    win.showSaveFilePicker = async (options: { suggestedName: string; startIn?: FileSystemHandle }) => {
      win.e2eSaveOptions = { suggestedName: options.suggestedName, startIn: options.startIn?.name ?? null }
      if (mode === 'cancel') throw new DOMException('The user aborted a request.', 'AbortError')
      if (mode === 'fail') {
        return {
          name: options.suggestedName,
          createWritable: async () => {
            throw new DOMException('The disk is full.', 'QuotaExceededError')
          },
        }
      }
      const exports = await (await navigator.storage.getDirectory()).getDirectoryHandle('exports', { create: true })
      return exports.getFileHandle(options.suggestedName, { create: true })
    }
  }, mode)
}

const saveOptions = (page: Page) => page.evaluate(() => (window as unknown as Record<string, unknown>).e2eSaveOptions)

/** The text of a file the stub saved. */
async function exportedText(page: Page, name: string): Promise<string> {
  return page.evaluate(async (name) => {
    const exports = await (await navigator.storage.getDirectory()).getDirectoryHandle('exports')
    return (await (await exports.getFileHandle(name)).getFile()).text()
  }, name)
}

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-PL-004: export a playlist to an m3u file', () => {
  test('saves the playlist as {name}.m3u8 with #EXTINF lines and paths inside the music folder', async ({ page }) => {
    await createPlaylist(page, 'Road trip')
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    for (const title of ['Noon', 'Mùa thu Hà Nội']) await addSong(page, title, 'Road trip')
    await expect.poll(async () => (await storedPlaylists(page))[0]!.files).toHaveLength(2)
    await insertIntoPlaylist(page, 'Road trip', 1, 'gone-source:Old Album/07 - Lost Song.mp3')
    await page.reload()
    await openPlaylist(page, 'Road trip')

    // Cancelling the save dialog does nothing.
    await stubSavePicker(page, 'cancel')
    await page.getByRole('button', { name: 'Export' }).click()
    await expect.poll(() => saveOptions(page)).toEqual({ suggestedName: 'Road trip.m3u8', startIn: 'My Music' })
    await expect(toast(page)).toHaveCount(0)

    await stubSavePicker(page, 'save')
    await page.getByRole('button', { name: 'Export' }).click()
    await expect(toast(page)).toHaveText('Exported “Road trip” to Road trip.m3u8.')
    const text = await exportedText(page, 'Road trip.m3u8')
    expect(text.split('\n')).toEqual([
      '#EXTM3U',
      expect.stringMatching(/^#EXTINF:1,The Test Tones - Noon$/),
      'The Test Tones/First Light/03 - Noon.flac',
      '#EXTINF:-1,07 - Lost Song',
      'Old Album/07 - Lost Song.mp3',
      expect.stringMatching(/^#EXTINF:\d+,山田 花子 - Mùa thu Hà Nội$/),
      'Unicode/mua-thu.mp3',
      '',
    ])
  })

  test('exports an empty playlist, and says when writing fails', async ({ page }) => {
    await createPlaylist(page, 'Empty')
    await stubSavePicker(page, 'save')
    await page.getByRole('button', { name: 'Export' }).click()
    await expect(toast(page)).toHaveText('Exported “Empty” to Empty.m3u8.')
    expect(await exportedText(page, 'Empty.m3u8')).toBe('#EXTM3U\n')

    await stubSavePicker(page, 'fail')
    await page.getByRole('button', { name: 'Export' }).click()
    await expect(toast(page)).toHaveText("Couldn't export “Empty”: The disk is full.")
  })
})
