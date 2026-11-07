import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, insertIntoPlaylist, nav, songList, storedPlaylists } from './helpers/setup'

const playlistList = (page: Page) => page.getByRole('list', { name: 'Playlists', exact: true })
const playlistSongs = (page: Page) => page.getByRole('list', { name: 'Playlist songs' })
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

/** Picks a file in the Playlists page's "Import" file picker. */
async function importFile(page: Page, name: string, content: string | Buffer) {
  await showPlaylists(page)
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await (await chooser).setFiles({ name, mimeType: 'audio/x-mpegurl', buffer: Buffer.from(content) })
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

test.describe('REQ-PL-005: import a playlist from an m3u file', () => {
  test('creates a new playlist of the songs found, in the file’s order, and opens it', async ({ page }) => {
    await createPlaylist(page, 'Road trip')
    const file = [
      '#EXTM3U',
      '#EXTINF:1,The Test Tones - Noon',
      'D:\\Music\\My Music\\The Test Tones\\First Light\\03 - Noon.flac',
      '#EXTINF:1,Sunrise',
      'file:///home/me/Music/the%20test%20tones/first%20light/01%20-%20SUNRISE.mp3',
      'https://radio.example.com/live.mp3',
      'Elsewhere/Not here.mp3',
      '',
      './Unicode/夜の歌.flac',
      'The Test Tones/First Light/03 - Noon.flac',
    ].join('\r\n')
    await importFile(page, 'Road trip.m3u', file)

    // The name was taken: the new playlist gets a number, and "Road trip" isn't changed.
    await expect(page.getByRole('heading', { name: 'Road trip (2)', level: 1 })).toBeVisible()
    await expect(toast(page)).toHaveText(
      'Imported 4 of 6 songs into “Road trip (2)”. 1 song was listed more than once and added once.',
    )
    await expect(playlistSongs(page).getByRole('listitem')).toHaveText([/Noon/, /Sunrise/, /夜の歌/])
    await expect
      .poll(() => storedPlaylists(page))
      .toEqual([
        { name: 'Road trip', files: [] },
        { name: 'Road trip (2)', files: ['03 - Noon.flac', '01 - Sunrise.mp3', '夜の歌.flac'] },
      ])
  })

  test('creates nothing when no song is found', async ({ page }) => {
    await importFile(page, 'Radio.m3u8', '#EXTM3U\nhttp://radio.example.com/a.mp3\nhttps://radio.example.com/b.mp3\n')
    await expect(toast(page)).toHaveText(
      'None of the 2 songs in “Radio.m3u8” were found in your library. No playlist was created.',
    )
    await expect(page.getByRole('heading', { name: 'Playlists', level: 1 })).toBeVisible()
    await expect(page.getByText('No playlists yet.')).toBeVisible()
    expect(await storedPlaylists(page)).toEqual([])
  })

  test('imports an .m3u file that is not valid UTF-8 (read as Windows-1252)', async ({ page }) => {
    // "Été\01 - Sunrise.mp3" with é and É as Windows-1252 bytes — invalid UTF-8.
    const bytes = Buffer.concat([Buffer.from([0xc9, 0x74, 0xe9]), Buffer.from('\\01 - Sunrise.mp3\r\n')])
    await importFile(page, 'Old player.m3u', bytes)
    await expect(page.getByRole('heading', { name: 'Old player', level: 1 })).toBeVisible()
    await expect(toast(page)).toHaveText('Imported 1 of 1 song into “Old player”.')
  })

  test('imports an exported playlist back as it was', async ({ page }) => {
    await createPlaylist(page, 'Mix')
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    for (const title of ['Dusk', 'Sunrise', '夜の歌']) await addSong(page, title, 'Mix')
    await openPlaylist(page, 'Mix')
    await expect(playlistSongs(page).getByRole('listitem')).toHaveCount(3)
    await stubSavePicker(page, 'save')
    await page.getByRole('button', { name: 'Export' }).click()
    await expect(toast(page)).toHaveText('Exported “Mix” to Mix.m3u8.')

    await importFile(page, 'Mix.m3u8', await exportedText(page, 'Mix.m3u8'))
    await expect(page.getByRole('heading', { name: 'Mix (2)', level: 1 })).toBeVisible()
    await expect(toast(page)).toHaveText('Imported 3 of 3 songs into “Mix (2)”.')
    await expect(playlistSongs(page).getByRole('listitem')).toHaveText([/Dusk/, /Sunrise/, /夜の歌/])
  })
})
