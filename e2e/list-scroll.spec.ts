import { expect, test, type Locator, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, songList } from './helpers/setup'

/** The page itself doesn't scroll; the song list does, and the heading stays in view at its bottom. */
async function expectListScrolls(page: Page, list: Locator, heading: string) {
  const main = page.locator('main')
  await expect(list).toBeVisible()
  const scroller = list.locator('xpath=ancestor-or-self::*[contains(@class, "song-scroll") or contains(@class, "track-list")][1]')
  expect(await main.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true)
  expect(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)

  await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeInViewport()
  await expect(list.getByRole('listitem').last()).toBeInViewport()
  expect(await main.evaluate((el) => el.scrollTop)).toBe(0)
}

test.beforeEach(async ({ page }) => {
  // Short enough that the fixture lists don't fit under their page headers.
  await page.setViewportSize({ width: 1280, height: 520 })
  await addFixtureLibrary(page)
})

test.describe('REQ-UI-003: song lists scroll inside the page', () => {
  test('album page', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: /First Light/ }).click()
    await expectListScrolls(page, page.getByRole('list', { name: 'Album songs' }), 'First Light')
  })

  test('Favorites and a playlist', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Playlists', exact: true }).click()
    await page.getByRole('button', { name: 'New playlist' }).click()
    await page.getByRole('dialog', { name: 'New playlist' }).getByLabel('Name').fill('Everything')
    await page.getByRole('dialog', { name: 'New playlist' }).getByRole('button', { name: 'Create' }).click()

    await nav(page).getByRole('button', { name: 'Songs' }).click()
    const hearts = songList(page).getByRole('button', { name: /^Favorite / })
    await expect(hearts).toHaveCount(9)
    for (const heart of await hearts.all()) await heart.click()
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await songList(page).getByRole('checkbox').first().click()
    await songList(page).getByRole('checkbox').last().click({ modifiers: ['Shift'] })
    await page.getByRole('toolbar', { name: 'Selected songs' }).getByRole('button', { name: 'Add to playlist' }).click()
    await page.getByRole('menu', { name: 'Add to playlist' }).getByRole('menuitem', { name: 'Everything' }).click()

    await nav(page).getByRole('button', { name: 'Favorites' }).click()
    await expectListScrolls(page, page.getByRole('list', { name: 'Favorite songs' }), 'Favorites')

    await nav(page).getByRole('button', { name: 'Playlists', exact: true }).click()
    await page.getByRole('list', { name: 'Playlists', exact: true }).getByRole('button', { name: /Everything/ }).click()
    await expectListScrolls(page, page.getByRole('list', { name: 'Playlist songs' }), 'Everything')
  })
})
