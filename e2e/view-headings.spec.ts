import { expect, test, type Page } from '@playwright/test'
import { installFsStubs } from './helpers/fs-stubs'
import { addFixtureLibrary, nav } from './helpers/setup'

const heading = (page: Page, view: string) => page.getByRole('heading', { name: view, exact: true, level: 1 })
const count = (page: Page) => page.locator('.view-header .view-count')

async function open(page: Page, view: string) {
  await nav(page).getByRole('button', { name: view, exact: true }).click()
  await expect(heading(page, view)).toBeVisible()
}

test.describe('REQ-UI-029: page title with its count', () => {
  test('list pages show their count right after the title, with no icon, and no separate count line; Sources has none', async ({ page }) => {
    await addFixtureLibrary(page)
    const expected = { Songs: '(9)', Albums: '(5)', Artists: '(4)', Favorites: '(0)', Playlists: '(0)' }
    for (const [view, value] of Object.entries(expected)) {
      await open(page, view)
      await expect(heading(page, view).locator('svg')).toHaveCount(0)
      await expect(count(page)).toHaveText(value)
      // In brackets, muted, regular, smaller than the title (18px), on the title's line, just after it.
      const [title, number] = await Promise.all([heading(page, view).boundingBox(), count(page).boundingBox()])
      expect(number!.x).toBeGreaterThan(title!.x + title!.width)
      expect(number!.x).toBeLessThan(title!.x + title!.width + 24)
      expect(number!.y).toBeGreaterThan(title!.y)
      expect(number!.y + number!.height).toBeLessThanOrEqual(title!.y + title!.height + 1)
      await expect(count(page)).toHaveCSS('font-weight', '400')
      await expect(count(page)).toHaveCSS('font-size', '18px')
      await expect(page.getByText(/^\d+ (songs?|albums?|artists?)$/)).toHaveCount(0)
    }

    await open(page, 'Sources')
    await expect(count(page)).toHaveCount(0)

    // The count follows the search.
    await open(page, 'Albums')
    await page.getByRole('searchbox').fill('light')
    await expect(count(page)).toHaveText('(1)')
  })

  test('Settings and the "add a music folder" pages have no count and no icon', async ({ page }) => {
    await installFsStubs(page)
    await page.goto('/')
    for (const view of ['Songs', 'Albums', 'Artists', 'Settings']) {
      await open(page, view)
      await expect(heading(page, view).locator('svg')).toHaveCount(0)
      await expect(count(page)).toHaveCount(0)
    }
  })
})
