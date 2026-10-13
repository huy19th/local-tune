import { expect, test, type Page } from '@playwright/test'
import { installFsStubs, pickFolder, setPermission } from './helpers/fs-stubs'
import { copyFolderToOpfs, FIXTURE_LIBRARY } from './helpers/opfs'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const songList = (page: Page) => page.getByRole('list', { name: 'Songs' })
const nowPlaying = (page: Page) => page.getByTestId('now-playing-title')
const player = (page: Page) => page.getByRole('contentinfo', { name: 'Player' })

/** Fixture songs are ~1 s long; slow playback 10× so a song stays current while the test acts. */
async function slowDown(page: Page) {
  await page.evaluate(() => {
    const audio = document.querySelector('audio')!
    audio.defaultPlaybackRate = 0.1
    audio.playbackRate = 0.1
    audio.addEventListener('loadstart', () => (audio.playbackRate = 0.1))
  })
}

const audioState = (page: Page) =>
  page.evaluate(() => {
    const audio = document.querySelector('audio')!
    return { paused: audio.paused, src: audio.src, volume: audio.volume }
  })

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
  await page.goto('/')
  await copyFolderToOpfs(page, FIXTURE_LIBRARY, 'My Music')
  await pickFolder(page, 'My Music')
  await page.getByRole('button', { name: 'Choose music folder' }).click()
  await expect(page.getByRole('list', { name: 'Music sources' })).toContainText('9 songs', { timeout: 20_000 })
  await nav(page).getByRole('button', { name: 'Songs' }).click()
})

test.describe('REQ-LIB-004: Songs view', () => {
  test('lists every song with title, artist, album and duration', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Songs' })).toBeVisible()
    await expect(songList(page).getByRole('listitem')).toHaveCount(9)
    const sunrise = songList(page).getByRole('listitem').filter({ hasText: 'Sunrise' })
    await expect(sunrise).toContainText('The Test Tones')
    await expect(sunrise).toContainText('First Light')
    await expect(sunrise).toContainText('0:01')
    await expect(songList(page)).toContainText('Mùa thu Hà Nội')
    await expect(songList(page)).toContainText('夜の歌')
  })

  test('sorts by a column, and reverses on a second click', async ({ page }) => {
    const rows = songList(page).getByRole('listitem')
    // Default: by title, A→Z.
    await expect(rows.first()).toContainText('Dusk')
    await expect(rows.nth(1)).toContainText('Morning')
    await page.getByRole('button', { name: 'Sort by title' }).click()
    await expect(rows.first()).toContainText('夜の歌')

    // Other columns: ties sorted by title, A→Z even when reversed.
    await page.getByRole('button', { name: 'Sort by artist' }).click()
    const tones = rows.filter({ hasText: 'The Test Tones' }).locator('.song-title')
    await expect(tones).toHaveText(['Dusk', 'Morning', 'Noon', 'Sunrise', 'Upper Case Extension'])
    await page.getByRole('button', { name: 'Sort by artist' }).click()
    await expect(tones).toHaveText(['Dusk', 'Morning', 'Noon', 'Sunrise', 'Upper Case Extension'])
  })
})

test.describe('REQ-PLAY-001: play a song', () => {
  test('plays the chosen song and highlights it', async ({ page }) => {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(player(page)).toContainText('The Test Tones')
    await expect(songList(page).locator('[aria-current="true"]')).toContainText('Sunrise')
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)
    expect((await audioState(page)).src).toMatch(/^blob:/)

    await player(page).getByRole('button', { name: 'Pause' }).click()
    await expect.poll(async () => (await audioState(page)).paused).toBe(true)
    await player(page).getByRole('button', { name: 'Play', exact: true }).click()
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)
  })

  test('plays all four formats', async ({ page }) => {
    await slowDown(page)
    for (const title of ['Sunrise', 'Morning', 'Noon', 'Dusk']) {
      await page.getByRole('button', { name: `Play ${title}` }).click()
      await expect(nowPlaying(page)).toHaveText(title)
      await expect.poll(async () => (await audioState(page)).paused, { message: title }).toBe(false)
    }
    await expect(player(page).getByRole('alert')).toHaveCount(0)
  })

  test('remembers the volume after a reload', async ({ page }) => {
    await player(page).getByRole('slider', { name: 'Volume' }).fill('0.3')
    await expect.poll(async () => (await audioState(page)).volume).toBeCloseTo(0.3)
    await page.reload()
    await expect(player(page).getByRole('slider', { name: 'Volume' })).toHaveValue('0.3')
    await expect.poll(async () => (await audioState(page)).volume).toBeCloseTo(0.3)
  })

  test('shows an error and moves on when a file was deleted', async ({ page }) => {
    await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory()
      const album = await (await (await root.getDirectoryHandle('My Music')).getDirectoryHandle('The Test Tones')).getDirectoryHandle('First Light')
      await album.removeEntry('01 - Sunrise.mp3')
    })
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(player(page).getByRole('alert')).toHaveText(/Couldn't play “Sunrise”: the file was moved or deleted\./)
    await expect(nowPlaying(page)).toHaveText('Upper Case Extension')
  })
})

test.describe('REQ-PLAY-002: play queue', () => {
  test('plays on through the list and stops after the last song', async ({ page }) => {
    const rows = songList(page).getByRole('listitem')
    const lastTwo = [await rows.nth(7).locator('.song-title').innerText(), await rows.nth(8).locator('.song-title').innerText()]
    await rows.nth(7).getByRole('button', { name: /^Play / }).click() // by position: two songs share a title
    await expect(nowPlaying(page)).toHaveText(lastTwo[1]!, { timeout: 5_000 })
    // After the last song: stopped, still showing it, ready to play again.
    // (The button also reads "Play" — disabled — while a song loads, so wait for it to be enabled.)
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeEnabled({ timeout: 5_000 })
    await expect.poll(async () => (await audioState(page)).paused).toBe(true)
    await expect(nowPlaying(page)).toHaveText(lastTwo[1]!)
    await expect(player(page).getByTestId('elapsed')).toHaveText('0:00')
  })

  test('"Next" and "Previous" move through the queue', async ({ page }) => {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Noon' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
    await player(page).getByRole('button', { name: 'Next' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    // Well into the song: one click still goes back a song.
    await page.evaluate(() => (document.querySelector('audio')!.currentTime = 0.8))
    await player(page).getByRole('button', { name: 'Previous' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
  })

  test('shows the queue, and plays a song picked from it', async ({ page }) => {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await player(page).getByRole('button', { name: 'Queue' }).click()
    const queue = page.getByRole('complementary', { name: 'Queue' })
    await expect(queue.getByRole('listitem')).toHaveCount(9)
    await expect(queue.locator('[aria-current="true"]')).toContainText('Sunrise')
    await queue.getByRole('button', { name: /Dusk/ }).click()
    await expect(nowPlaying(page)).toHaveText('Dusk')
  })
})

test.describe('REQ-SRC-003: songs from a folder without access', () => {
  test('are marked unavailable, and playing one restores access first', async ({ page }) => {
    await setPermission(page, 'My Music', 'prompt')
    await page.reload()
    await expect(songList(page).getByRole('listitem').first()).toContainText('(needs access)')

    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click() // the stub grants access when asked
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(songList(page)).not.toContainText('(needs access)')
    await expect(page.getByRole('region', { name: 'Folder access' })).toHaveCount(0)
  })
})
