import { expect, test, type Locator, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, songList } from './helpers/setup'

/**
 * The page scrolls as a whole: the main area is the scroller, the list has none of its own, the page heading scrolls
 * away, and the top bar stays at the top, blurring what passes under it.
 */
async function expectPageScrolls(page: Page, list: Locator, heading: string) {
  const main = page.locator('main')
  await expect(list).toBeVisible()
  expect(await main.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  expect(await list.evaluate((el) => getComputedStyle(el).overflowY)).toBe('visible')
  const bar = page.locator('.top-bar')
  const barBefore = (await bar.boundingBox())!

  await main.evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect(list.getByRole('listitem').last()).toBeInViewport()
  await expect(page.getByRole('heading', { name: heading, level: 1 })).not.toBeInViewport()
  expect((await bar.boundingBox())!.y).toBe(barBefore.y)
  expect(await bar.evaluate((el) => getComputedStyle(el).backdropFilter)).toContain('blur')
}

test.beforeEach(async ({ page }) => {
  // Short enough that the fixture lists don't fit under their page headers.
  await page.setViewportSize({ width: 1280, height: 520 })
  await addFixtureLibrary(page)
})

test.describe('REQ-UI-022: pages scroll as a whole under a sticky top bar', () => {
  test('Songs view (a virtual list) and an album page', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await expectPageScrolls(page, songList(page), 'Songs')

    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: 'First Light', exact: true }).click()
    await expectPageScrolls(page, page.getByRole('list', { name: 'Album songs' }), 'First Light')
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
    await expectPageScrolls(page, page.getByRole('list', { name: 'Favorite songs' }), 'Favorites')

    await nav(page).getByRole('button', { name: 'Playlists', exact: true }).click()
    await page.getByRole('list', { name: 'Playlists', exact: true }).getByRole('button', { name: /Everything/ }).click()
    await expectPageScrolls(page, page.getByRole('list', { name: 'Playlist songs' }), 'Everything')
  })
})
