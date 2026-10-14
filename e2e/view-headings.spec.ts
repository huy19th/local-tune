import { expect, test, type Page } from '@playwright/test'
import { installFsStubs, pickFolder } from './helpers/fs-stubs'

const VIEWS = ['Songs', 'Albums', 'Artists', 'Favorites', 'Playlists', 'Sources'] as const

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })

/** The page heading shows the same icon as the view's sidebar button, before its title. */
async function expectHeadingIcon(page: Page, view: string) {
  await nav(page).getByRole('button', { name: view, exact: true }).click()
  const heading = page.getByRole('heading', { name: view, exact: true, level: 1 })
  await expect(heading).toBeVisible()
  const sidebarIcon = await nav(page).getByRole('button', { name: view, exact: true }).locator('svg').innerHTML()
  await expect(heading.locator('svg')).toHaveCount(1)
  expect(await heading.locator('svg').innerHTML()).toBe(sidebarIcon)
  const [icon, text] = await Promise.all([heading.locator('svg').boundingBox(), heading.boundingBox()])
  expect(icon!.x).toBeLessThan(text!.x + 8)
}

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
  await page.goto('/')
  await expect(nav(page).getByRole('button', { name: 'Sources' })).toHaveAttribute('aria-current', 'page')
})

test.describe('REQ-UI-002: view icon in page headings', () => {
  test('the "add a music folder" empty states show the view icon', async ({ page }) => {
    for (const view of ['Songs', 'Albums', 'Artists']) await expectHeadingIcon(page, view)
  })

  test('every sidebar view shows its icon left of the title', async ({ page }) => {
    await pickFolder(page, 'Jazz')
    await page.getByRole('button', { name: 'Choose music folder' }).click()
    await expect(page.getByRole('list', { name: 'Music sources' })).toBeVisible()
    for (const view of VIEWS) await expectHeadingIcon(page, view)
  })
})
