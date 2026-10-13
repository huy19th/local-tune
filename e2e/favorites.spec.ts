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
    await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: /First Light/ }).click()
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

  test('lists favorites newest first, plays them all, and drops unfavorited songs', async ({ page }) => {
    for (const title of ['Morning', 'Sunrise', 'Upper Case Extension']) await heart(page, title).click()
    await nav(page).getByRole('button', { name: 'Favorites' }).click()
    const rows = favoriteList(page).getByRole('listitem')
    await expect(rows).toHaveText([/Upper Case Extension/, /Sunrise/, /Morning/])

    await page.getByLabel('Sort by').selectOption('title')
    await expect(rows).toHaveText([/Morning/, /Sunrise/, /Upper Case Extension/])
    await page.getByLabel('Sort by').selectOption('recent')

    await slowDown(page)
    await page.getByRole('button', { name: 'Play all' }).click()
    await expect(nowPlaying(page)).toHaveText('Upper Case Extension')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(page.getByRole('complementary', { name: 'Queue' }).getByRole('listitem')).toHaveCount(3)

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
    // Not in the library: listed separately and can be removed.
    const missing = page.getByRole('list', { name: 'Unavailable' })
    await expect(missing.getByRole('listitem')).toHaveText([/Lost Song\s*Not in your library/])
    await missing.getByRole('button', { name: 'Remove Lost Song from favorites' }).click()
    await expect(page.getByRole('list', { name: 'Unavailable' })).toHaveCount(0)
  })
})
