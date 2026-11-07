import { expect, test, type Page } from '@playwright/test'
import { installFsStubs } from './helpers/fs-stubs'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const navWidth = async (page: Page) => (await nav(page).boundingBox())!.width

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
  await page.goto('/')
  await expect(nav(page).getByRole('button', { name: 'Sources' })).toHaveAttribute('aria-current', 'page')
})

test.describe('REQ-UI-001: collapsible sidebar', () => {
  test('collapses to icons with tooltips, and the choice survives a reload', async ({ page }) => {
    const collapse = nav(page).getByRole('button', { name: 'Collapse sidebar' })
    await expect(collapse).toHaveAttribute('aria-expanded', 'true')
    const mainBefore = (await page.locator('main').boundingBox())!.width

    await collapse.click()
    const expand = nav(page).getByRole('button', { name: 'Expand sidebar' })
    await expect(expand).toHaveAttribute('aria-expanded', 'false')
    await expect.poll(() => navWidth(page)).toBe(80)
    await expect.poll(async () => (await page.locator('main').boundingBox())!.width).toBeGreaterThan(mainBefore)
    await expect(nav(page).getByText('Local Tune')).toBeHidden()

    // Buttons keep their names and the current page; labels show only as tooltips.
    const songs = nav(page).getByRole('button', { name: 'Songs' })
    const songsLabel = songs.locator('.nav-label')
    await expect(songsLabel).toHaveCSS('opacity', '0')
    await songs.hover()
    await expect(songsLabel).toHaveCSS('opacity', '1')
    await page.mouse.move(600, 300)
    await expect(songsLabel).toHaveCSS('opacity', '0')
    await expect(nav(page).getByRole('button', { name: 'Sources' })).toHaveAttribute('aria-current', 'page')

    // Keyboard: focusing shows the tooltip, Enter navigates.
    await expand.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(nav(page).getByRole('button', { name: 'Settings' })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    const sources = nav(page).getByRole('button', { name: 'Sources' })
    await expect(sources).toBeFocused()
    await expect(sources.locator('.nav-label')).toHaveCSS('opacity', '1')
    await songs.focus()
    await page.keyboard.press('Enter')
    await expect(songs).toHaveAttribute('aria-current', 'page')

    await page.reload()
    await expect(nav(page).getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
    await expect.poll(() => navWidth(page)).toBe(80)

    await nav(page).getByRole('button', { name: 'Expand sidebar' }).click()
    await expect.poll(() => navWidth(page)).toBe(240)
    await expect(nav(page).getByText('Local Tune')).toBeVisible()
  })

  test('collapses on its own in a narrow window', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 700 })
    await expect(nav(page).getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
    await expect.poll(() => navWidth(page)).toBe(80)

    // A manual expand works there, but isn't saved, and widening goes back to the saved (expanded) state.
    await nav(page).getByRole('button', { name: 'Expand sidebar' }).click()
    await expect.poll(() => navWidth(page)).toBe(240)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.setViewportSize({ width: 800, height: 700 })
    await expect.poll(() => navWidth(page)).toBe(80)
    await page.setViewportSize({ width: 1280, height: 720 })
    await expect.poll(() => navWidth(page)).toBe(240)
  })
})
