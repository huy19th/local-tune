import { expect, test, type Page } from '@playwright/test'
import { installFsStubs, pickFolder } from './helpers/fs-stubs'
import { copyFolderToOpfs, FIXTURE_LIBRARY } from './helpers/opfs'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const albumGrid = (page: Page) => page.getByRole('list', { name: 'Albums' })
const artistList = (page: Page) => page.getByRole('list', { name: 'Artists' })
const nowPlaying = (page: Page) => page.getByTestId('now-playing-title')
const player = (page: Page) => page.getByRole('contentinfo', { name: 'Player' })
const queueItems = async (page: Page) => {
  await player(page).getByRole('button', { name: 'Queue' }).click()
  return page.getByRole('complementary', { name: 'Queue' }).getByRole('listitem')
}

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
  await page.goto('/')
  await copyFolderToOpfs(page, FIXTURE_LIBRARY, 'My Music')
  await pickFolder(page, 'My Music')
  await page.getByRole('button', { name: 'Choose music folder' }).click()
  await expect(page.getByRole('list', { name: 'Music sources' })).toContainText('9 songs', { timeout: 20_000 })
  // Fixture songs are ~1 s long; slow playback so the first song is still current when checked.
  await page.evaluate(() => {
    const audio = document.querySelector('audio')!
    audio.defaultPlaybackRate = 0.1
    audio.addEventListener('loadstart', () => (audio.playbackRate = 0.1))
  })
})

test.describe('REQ-LIB-005: Albums view', () => {
  test.beforeEach(async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Albums' }).click()
  })

  test('shows every album with its name, artist and cover or placeholder', async ({ page }) => {
    const cards = albumGrid(page).getByRole('listitem')
    await expect(cards).toHaveCount(5)
    await expect(cards.nth(0)).toHaveText(/First Light\s*2021 • The Test Tones/)
    await expect(cards.nth(1)).toHaveText(/Tuyển tập\s*2019 • 山田 花子/)
    await expect(cards.nth(2)).toHaveText(/夜\s*Nguyễn Văn Ánh/)
    // Same album name, different artists: two albums, "Unknown" names last.
    await expect(cards.nth(3)).toHaveText(/Unknown Album\s*The Test Tones/)
    await expect(cards.nth(4)).toHaveText(/Unknown Album\s*Unknown Artist/)

    await expect(cards.nth(0).locator('.cover img')).toHaveCount(1)
    await expect(cards.nth(1).locator('.cover img')).toHaveCount(0)
    await expect(cards.nth(1).locator('.cover svg')).toHaveCount(1)
  })

  test('opens an album with its songs in disc + track order, and plays it', async ({ page }) => {
    await albumGrid(page).getByRole('button', { name: 'First Light', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'First Light', level: 1 })).toBeVisible()
    await expect(page.getByText('2021 · 4 songs')).toBeVisible()
    const songs = page.getByRole('list', { name: 'Album songs' }).getByRole('listitem')
    // The WAV has no disc number or album artist tag, and still sorts as track 4 of this album.
    await expect(songs).toHaveText([/Sunrise/, /Morning/, /Noon/, /Dusk/])

    const header = page.locator('.detail-header')
    await header.getByRole('button', { name: 'Play album' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(await queueItems(page)).toHaveCount(4)
    await expect(page.getByRole('list', { name: 'Album songs' }).locator('[aria-current="true"]')).toContainText('Sunrise')

    // While the album plays its button pauses it, and playing again resumes the same song.
    await header.getByRole('button', { name: 'Pause' }).click()
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    await header.getByRole('button', { name: 'Play album' }).click()
    await expect(player(page).getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
  })

  test('adds an album to the queue without interrupting the current song', async ({ page }) => {
    await albumGrid(page).getByRole('button', { name: 'First Light', exact: true }).click()
    await page.getByRole('list', { name: 'Album songs' }).getByRole('button', { name: 'Play Noon' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')

    await page.getByRole('button', { name: 'Add album to queue' }).click()
    await expect(page.locator('.toast')).toHaveText(/Added “First Light” to the queue\./)
    await expect(nowPlaying(page)).toHaveText('Noon')
    await expect(await queueItems(page)).toHaveText([/Sunrise/, /Morning/, /Noon/, /Dusk/, /Sunrise/, /Morning/, /Noon/, /Dusk/])
  })

  test('goes from an album to its artist and back', async ({ page }) => {
    await albumGrid(page).getByRole('button', { name: 'First Light', exact: true }).click()
    await page.locator('.detail-header').getByRole('button', { name: 'The Test Tones' }).click()
    await expect(page.getByRole('heading', { name: 'The Test Tones', level: 1 })).toBeVisible()
    await expect(nav(page).getByRole('button', { name: 'Artists' })).toHaveAttribute('aria-current', 'page')
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'First Light', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(albumGrid(page)).toBeVisible()
  })

  test('sorts and selects album songs like the Songs view, and goes back to track order', async ({ page }) => {
    await albumGrid(page).getByRole('button', { name: 'First Light', exact: true }).click()
    const list = page.getByRole('list', { name: 'Album songs' })
    const songs = list.getByRole('listitem')
    await page.getByRole('button', { name: 'Sort by title' }).click()
    await expect(songs).toHaveText([/Dusk/, /Morning/, /Noon/, /Sunrise/])
    await page.getByRole('button', { name: 'Sort by title' }).click()
    await expect(songs).toHaveText([/Sunrise/, /Noon/, /Morning/, /Dusk/])
    // A third click restores the album's own order.
    await page.getByRole('button', { name: 'Sort by title' }).click()
    await expect(songs).toHaveText([/Sunrise/, /Morning/, /Noon/, /Dusk/])

    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await list.getByRole('checkbox', { name: 'Select Sunrise' }).click()
    await list.getByRole('checkbox', { name: 'Select Noon' }).click({ modifiers: ['Shift'] })
    await expect(page.getByRole('toolbar', { name: 'Selected songs' })).toContainText('3 selected')
  })
})

test.describe('REQ-LIB-006: Artists view', () => {
  test.beforeEach(async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Artists' }).click()
  })

  test('lists artists alphabetically with album and song counts', async ({ page }) => {
    await expect(artistList(page).getByRole('listitem')).toHaveText([
      /Nguyễn Văn Ánh\s*1 album · 1 song/,
      /The Test Tones\s*2 albums · 5 songs/,
      /山田 花子\s*1 album · 1 song/,
      /Unknown Artist\s*1 album · 2 songs/,
    ])
  })

  test('opens an artist with their albums and songs, and plays them all', async ({ page }) => {
    await artistList(page).getByRole('button', { name: /The Test Tones/ }).click()
    await expect(page.getByRole('heading', { name: 'The Test Tones', level: 1 })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Albums' }).getByRole('listitem')).toHaveText([/First Light/, /Unknown Album/])
    const songs = page.getByRole('list', { name: 'Artist songs' }).getByRole('listitem')
    await expect(songs).toHaveText([/Sunrise/, /Morning/, /Noon/, /Dusk/, /Upper Case Extension/])

    await page.getByRole('button', { name: 'Play all' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(await queueItems(page)).toHaveCount(5)

    // An album card on the artist page opens that album.
    await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: 'Unknown Album', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Unknown Album', level: 1 })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Album songs' }).getByRole('listitem')).toHaveText([/Upper Case Extension/])
  })
})
