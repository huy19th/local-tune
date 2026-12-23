import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown, songList } from './helpers/setup'

const searchBox = (page: Page) => page.getByRole('searchbox', { name: 'Search' })
const searchBar = (page: Page) => page.getByRole('search')
const albumGrid = (page: Page) => page.getByRole('list', { name: 'Albums' })
const artistGrid = (page: Page) => page.getByRole('list', { name: 'Artists' })
const show = (page: Page, view: string) => nav(page).getByRole('button', { name: view, exact: true }).click()

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-LIB-007: library search', () => {
  test('is on every library view, but not on Sources, with a placeholder naming the view', async ({ page }) => {
    await expect(searchBox(page)).toHaveCount(0)
    for (const [view, placeholder] of [
      ['Songs', 'Search songs'],
      ['Albums', 'Search albums'],
      ['Artists', 'Search artists'],
      ['Favorites', 'Search favorites'],
      ['Playlists', 'Search playlists'],
    ]) {
      await show(page, view!)
      await expect(searchBox(page)).toHaveAttribute('placeholder', placeholder!)
    }
    await show(page, 'Sources')
    await expect(searchBox(page)).toHaveCount(0)
  })

  test('filters songs by title, artist and album artist, ignoring case, accents and word order', async ({ page }) => {
    await show(page, 'Songs')
    const songs = songList(page).getByRole('listitem')
    await expect(songs).toHaveCount(9)

    await searchBox(page).fill('MUA THU')
    await expect(songs).toHaveText([/Mùa thu Hà Nội/])
    await expect(page.locator('.view-count')).toHaveText('(1)')

    await searchBox(page).fill('tones sunrise')
    await expect(songs).toHaveText([/Sunrise/])

    // Artist names, not album names.
    await searchBox(page).fill('nguyen van')
    await expect(songs).toHaveText([/夜の歌/])
    await searchBox(page).fill('first light')
    await expect(page.getByText('No results for “first light”')).toBeVisible()
    await expect(songList(page)).toHaveCount(0)

    await page.getByRole('button', { name: 'Clear search' }).last().click()
    await expect(searchBox(page)).toHaveValue('')
    await expect(songs).toHaveCount(9)
  })

  test('keeps the text when switching views, and searches each view by its own fields', async ({ page }) => {
    await show(page, 'Songs')
    await searchBox(page).fill('light')
    await expect(page.getByText('No results for “light”')).toBeVisible()

    await show(page, 'Albums')
    await expect(searchBox(page)).toHaveValue('light')
    await expect(albumGrid(page).getByRole('listitem')).toHaveText([/First Light/])

    await searchBox(page).fill('tones')
    await expect(page.getByText('No results for “tones”')).toBeVisible()
    await show(page, 'Artists')
    await expect(artistGrid(page).getByRole('listitem')).toHaveText([/The Test Tones/])
    await show(page, 'Songs')
    await expect(songList(page).getByRole('listitem')).toHaveCount(5)

    // Sources has no search bar; the text comes back with the next library view, but not after a reload.
    await show(page, 'Sources')
    await show(page, 'Songs')
    await expect(searchBox(page)).toHaveValue('tones')
    await page.reload()
    await show(page, 'Songs')
    await expect(searchBox(page)).toHaveValue('')
  })

  test('filters favorites and playlists', async ({ page }) => {
    await show(page, 'Songs')
    for (const title of ['Sunrise', 'Noon']) {
      await songList(page).getByRole('button', { name: `Favorite ${title}` }).click()
    }
    await show(page, 'Favorites')
    await searchBox(page).fill('noon')
    await expect(page.getByRole('list', { name: 'Favorite songs' }).getByRole('listitem')).toHaveText([/Noon/])

    await show(page, 'Playlists')
    await searchBox(page).fill('')
    for (const name of ['Road trip', 'Focus']) {
      await page.getByRole('button', { name: 'New playlist' }).click()
      await page.getByRole('textbox', { name: 'Name' }).fill(name)
      await page.getByRole('button', { name: 'Create' }).click()
      await show(page, 'Playlists')
    }
    await searchBox(page).fill('road')
    await expect(page.getByRole('list', { name: 'Playlists' }).getByRole('listitem')).toHaveText([/Road trip/])
  })

  test('playing a filtered song queues only the shown songs', async ({ page }) => {
    await slowDown(page)
    await show(page, 'Songs')
    await searchBox(page).fill('the test tones')
    const songs = songList(page).getByRole('listitem')
    await expect(songs).toHaveCount(5)
    await songs.filter({ hasText: 'Dusk' }).dblclick()
    await expect(nowPlaying(page)).toHaveText('Dusk')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(page.getByRole('complementary', { name: 'Queue' }).getByRole('listitem')).toHaveCount(5)
  })

  test('on an album page, typing goes back to Albums, filtered', async ({ page }) => {
    await show(page, 'Albums')
    await albumGrid(page).getByRole('button', { name: 'First Light', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'First Light', level: 1 })).toBeVisible()
    await expect(searchBox(page)).toHaveAttribute('placeholder', 'Search albums')

    await searchBox(page).fill('tuyen')
    await expect(page.getByRole('heading', { name: 'Albums', level: 1 })).toBeVisible()
    await expect(albumGrid(page).getByRole('listitem')).toHaveText([/Tuyển tập/])
    await expect(searchBox(page)).toBeFocused()

    // Opening an album keeps the text, and Back returns to the filtered grid.
    await albumGrid(page).getByRole('button', { name: 'Tuyển tập', exact: true }).click()
    await expect(searchBox(page)).toHaveValue('tuyen')
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(albumGrid(page).getByRole('listitem')).toHaveText([/Tuyển tập/])
  })

  test('Escape clears the field and keeps focus in it; the clear button empties it', async ({ page }) => {
    await show(page, 'Songs')
    await searchBox(page).click()
    await page.keyboard.type('noon')
    await expect(songList(page).getByRole('listitem')).toHaveText([/Noon/])

    await page.keyboard.press('Escape')
    await expect(searchBox(page)).toHaveValue('')
    await expect(searchBox(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(searchBox(page)).toBeFocused()

    // No keyboard shortcut focuses the field (removed 2026-10-15).
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await page.keyboard.press('/')
    await page.keyboard.press('Control+k')
    await expect(searchBox(page)).not.toBeFocused()

    await searchBox(page).fill('dusk')
    await searchBar(page).getByRole('button', { name: 'Clear search' }).click()
    await expect(searchBox(page)).toHaveValue('')
  })

  test('stays at the top while a page scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 420 })
    await show(page, 'Artists')
    await artistGrid(page).getByRole('button', { name: /The Test Tones/ }).click()
    const main = page.locator('main')
    const before = (await searchBar(page).boundingBox())!
    await main.evaluate((el) => (el.scrollTop = el.scrollHeight))
    expect(await main.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    const after = (await searchBar(page).boundingBox())!
    expect(after.y).toBe(before.y)
    // REQ-UI-022: the top bar it sits in reaches the top of the main area.
    const bar = (await page.locator('.top-bar').boundingBox())!
    expect(bar.y + bar.height).toBeGreaterThan((await main.boundingBox())!.y)
    expect(after.y).toBeGreaterThanOrEqual((await main.boundingBox())!.y)
  })
})
