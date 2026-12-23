import { expect, test, type Page } from '@playwright/test'
import { setPermission } from './helpers/fs-stubs'
import { addFixtureLibrary, nav, nowPlaying, player, putRecord, readTable, slowDown, songList } from './helpers/setup'

const favoriteList = (page: Page) => page.getByRole('list', { name: 'Favorite songs' })
const heart = (page: Page, title: string) => songList(page).getByRole('button', { name: `Favorite ${title}` })

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
  await nav(page).getByRole('button', { name: 'Songs' }).click()
})

test.describe('REQ-FAV-001: mark a song as favorite', () => {
  test('toggles from a song row, shows in the player bar, and survives a reload', async ({ page }) => {
    await heart(page, 'Noon').click()
    await expect(heart(page, 'Noon')).toHaveAttribute('aria-pressed', 'true')

    // The same song in the player bar shows the change at once, and can toggle it back.
    await slowDown(page)
    await songList(page).getByRole('button', { name: 'Play Noon' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
    const playerHeart = player(page).getByRole('button', { name: 'Favorite Noon' })
    await expect(playerHeart).toHaveAttribute('aria-pressed', 'true')
    await playerHeart.click()
    await expect(heart(page, 'Noon')).toHaveAttribute('aria-pressed', 'false')
    await playerHeart.click()

    await expect.poll(async () => (await readTable(page, 'favorites')).length).toBe(1)
    await page.reload()
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await expect(heart(page, 'Noon')).toHaveAttribute('aria-pressed', 'true')
    await expect(heart(page, 'Sunrise')).toHaveAttribute('aria-pressed', 'false')
  })

  test('toggles from an album page', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: 'First Light', exact: true }).click()
    await page.getByRole('list', { name: 'Album songs' }).getByRole('button', { name: 'Favorite Dusk' }).click()
    await nav(page).getByRole('button', { name: 'Favorites' }).click()
    await expect(favoriteList(page).getByRole('listitem')).toHaveText([/Dusk/])
  })
})

test.describe('REQ-FAV-002: Favorites view', () => {
  test('explains how to add favorites when there are none', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Favorites' }).click()
    await expect(page.getByText('No favorites yet.')).toBeVisible()
  })

  test('lists favorites like the Songs view, plays them from the clicked song, and drops unfavorited songs', async ({ page }) => {
    for (const title of ['Sunrise', 'Upper Case Extension', 'Morning']) await heart(page, title).click()
    await nav(page).getByRole('button', { name: 'Favorites' }).click()
    const rows = favoriteList(page).getByRole('listitem')
    // Same columns and sorting as Songs: by title by default, column headers to change it.
    await expect(rows).toHaveText([/Morning/, /Sunrise/, /Upper Case Extension/])
    await expect(rows.filter({ hasText: 'Sunrise' })).toContainText('First Light')
    await page.getByRole('button', { name: 'Sort by title' }).click()
    await expect(rows).toHaveText([/Upper Case Extension/, /Sunrise/, /Morning/])
    await expect(page.getByRole('button', { name: 'Play all' })).toHaveCount(0)

    // Playing one plays the favorites, in the shown order, from that song on.
    await slowDown(page)
    await favoriteList(page).getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    const queue = page.getByRole('complementary', { name: 'Queue' })
    await expect(queue.getByRole('listitem')).toHaveText([/Upper Case Extension/, /Sunrise/, /Morning/])
    await expect(queue.locator('[aria-current="true"]')).toContainText('Sunrise')
    // The queue panel covers the right of the page.
    await queue.getByRole('button', { name: 'Close queue' }).click()
    await expect(queue).toBeHidden()

    await favoriteList(page).getByRole('button', { name: 'Favorite Sunrise' }).click()
    await expect(rows).toHaveText([/Upper Case Extension/, /Morning/])
  })

  test('shows favorites that are unavailable instead of hiding them', async ({ page }) => {
    await heart(page, 'Sunrise').click()
    await expect.poll(async () => (await readTable(page, 'favorites')).length).toBe(1)
    // A favorite whose song is no longer in the library (e.g. its folder was removed).
    await putRecord(page, 'favorites', { songId: 'gone-source:Old/Lost Song.mp3', addedAt: 1 })
    await setPermission(page, 'My Music', 'prompt')
    await page.reload()
    await nav(page).getByRole('button', { name: 'Favorites' }).click()

    // No folder access: still listed, marked as needing access.
    await expect(favoriteList(page).getByRole('listitem')).toHaveText([/Sunrise.*needs access/])
    // Not in the library: named in a notice, and can be removed.
    const missing = page.getByRole('region', { name: 'Unavailable favorites' })
    await expect(missing).toContainText('1 favorite is no longer in your library')
    await expect(missing).toContainText('Lost Song')
    await missing.getByRole('button', { name: 'Remove from favorites' }).click()
    await expect(missing).toHaveCount(0)
    await expect(favoriteList(page).getByRole('listitem')).toHaveCount(1)
  })
})
