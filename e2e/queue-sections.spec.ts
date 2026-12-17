import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown } from './helpers/setup'

/** REQ-PLAY-015: the queue panel split under Played / Now playing / Next, with "Added" labels. */

const queue = (page: Page) => page.getByRole('complementary', { name: 'Queue' })
const headings = (page: Page) => queue(page).getByRole('heading', { level: 3 })
const entry = (page: Page, title: string) => queue(page).getByRole('listitem').filter({ hasText: title }).first()
const addedTitles = (page: Page) =>
  queue(page).locator('.queue-entry:has(.queue-added) .queue-title').allTextContents()

async function playAlbum(page: Page, songTitle: string) {
  await nav(page).getByRole('button', { name: 'Albums' }).click()
  await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: /First Light/ }).click()
  await slowDown(page)
  await page.getByRole('list', { name: 'Album songs' }).getByRole('button', { name: `Play ${songTitle}` }).click()
  await expect(nowPlaying(page)).toHaveText(songTitle)
}

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-PLAY-015: queue with headings and "Added" labels', () => {
  test('splits the queue into Played, Now playing and Next, leaving out empty parts', async ({ page }) => {
    await playAlbum(page, 'Sunrise')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(headings(page)).toHaveText(['Now playing', 'Next'])

    await entry(page, 'Noon').getByRole('button', { name: /^Noon/ }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
    await expect(headings(page)).toHaveText(['Played', 'Now playing', 'Next'])
    // Headings are not entries.
    await expect(queue(page).getByRole('listitem')).toHaveCount(4)
    // Played songs are muted.
    const color = (title: string) =>
      entry(page, title).locator('.queue-title').evaluate((el) => getComputedStyle(el).color)
    await page.mouse.move(0, 0)
    expect(await color('Sunrise')).not.toBe(await color('Dusk'))

    await entry(page, 'Dusk').getByRole('button', { name: /^Dusk/ }).click()
    await expect(nowPlaying(page)).toHaveText('Dusk')
    await expect(headings(page)).toHaveText(['Played', 'Now playing'])
  })

  test('labels songs added with Play next and Add to queue until they play, and after a reload', async ({ page }) => {
    await playAlbum(page, 'Sunrise')
    await page.getByRole('button', { name: 'More options for Dusk' }).click()
    await page.getByRole('menuitem', { name: 'Play next' }).click()
    await page.getByRole('button', { name: 'More options for Morning' }).click()
    await page.getByRole('menuitem', { name: 'Add to queue' }).click()

    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(queue(page).locator('.queue-title')).toHaveText(['Sunrise', 'Dusk', 'Morning', 'Noon', 'Dusk', 'Morning'])
    expect(await addedTitles(page)).toEqual(['Dusk', 'Morning'])
    await expect(queue(page).locator('.queue-entry').nth(1).locator('.queue-added')).toHaveText('Added')

    await page.reload()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    expect(await addedTitles(page)).toEqual(['Dusk', 'Morning'])

    // Once it plays, the label is gone.
    await slowDown(page)
    await queue(page).locator('.queue-entry').nth(1).getByRole('button', { name: /^Dusk/ }).click()
    await expect(nowPlaying(page)).toHaveText('Dusk')
    expect(await addedTitles(page)).toEqual(['Morning'])
  })

  test('opens scrolled to Now playing', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await slowDown(page)
    await page.setViewportSize({ width: 1280, height: 420 })
    const rows = page.getByRole('list', { name: 'Songs' }).getByRole('listitem')
    const count = await rows.count()
    await rows.nth(Math.floor(count / 2)).getByRole('button', { name: /^Play / }).click({ force: true })
    await player(page).getByRole('button', { name: 'Queue' }).click()
    const list = queue(page).locator('ol')
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    // Now playing at the top, unless the list can't scroll that far.
    const { top, atEnd } = await list.evaluate((el) => {
      const heading = [...el.querySelectorAll('h3')].find((h) => h.textContent === 'Now playing')!
      return {
        top: heading.parentElement!.getBoundingClientRect().top - el.getBoundingClientRect().top,
        atEnd: Math.abs(el.scrollTop + el.clientHeight - el.scrollHeight) < 2,
      }
    })
    expect(Math.abs(top) < 2 || (top > 0 && atEnd)).toBe(true)
  })
})
