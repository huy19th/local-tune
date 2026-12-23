import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav } from './helpers/setup'

// Scrollbars as on a desktop (Playwright hides them by default), where one takes room from the page.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const searchBox = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector('.top-bar-center')!.getBoundingClientRect()
    const main = document.querySelector('.main')!
    return { x: box.x, width: box.width, scrolls: main.scrollHeight > main.clientHeight }
  })

test.describe('REQ-UI-021: top bar with Back, Next and a centered search', () => {
  test('the search has the same place and width on a short page and on one long enough to scroll', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 600 })
    await addFixtureLibrary(page)
    await nav(page).getByRole('button', { name: 'Playlists' }).click()
    const short = await searchBox(page)
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await expect(page.getByRole('list', { name: 'Songs' }).getByRole('listitem')).toHaveCount(9)
    const long = await searchBox(page)
    expect(short.scrolls).toBe(false)
    expect(long.scrolls).toBe(true)
    expect(long).toMatchObject({ x: short.x, width: short.width })
  })
})
