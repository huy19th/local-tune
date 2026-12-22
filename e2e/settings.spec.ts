import { expect, test, type Page } from '@playwright/test'
import { installFsStubs } from './helpers/fs-stubs'
import { addFixtureLibrary } from './helpers/setup'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const settingsButton = (page: Page) => nav(page).getByRole('button', { name: 'Settings', exact: true })
const heading = (page: Page) => page.getByRole('heading', { name: 'Settings', exact: true, level: 1 })

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
})

test.describe('REQ-UI-004: settings page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await expect(nav(page).getByRole('button', { name: 'Sources' })).toHaveAttribute('aria-current', 'page')
  })

  test('opens from a gear item below the other views, with the same icon in its heading and no search bar', async ({
    page,
  }) => {
    // Below Sources (the last view) and set apart from it.
    const [sources, settings] = await Promise.all([
      nav(page).getByRole('button', { name: 'Sources' }).boundingBox(),
      settingsButton(page).boundingBox(),
    ])
    expect(settings!.y).toBeGreaterThan(sources!.y + sources!.height + 16)

    await settingsButton(page).click()
    await expect(settingsButton(page)).toHaveAttribute('aria-current', 'page')
    await expect(heading(page)).toBeVisible()
    await expect(heading(page).locator('svg')).toHaveCount(1)
    expect(await heading(page).locator('svg').innerHTML()).toBe(await settingsButton(page).locator('svg').innerHTML())

    await expect(page.getByRole('search')).toHaveCount(0)
    const appearance = page.getByRole('region', { name: 'Appearance' })
    await expect(appearance.getByRole('heading', { name: 'Appearance', level: 2 })).toBeVisible()
    // Its options come with REQ-UI-005 to REQ-UI-009, and there is nothing to save.
    await expect(appearance.getByRole('radiogroup', { name: 'Theme' })).toBeVisible()
    await expect(appearance.getByRole('radiogroup', { name: 'Text size' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)

    // Other views still have their search bar.
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await expect(page.getByRole('search')).toBeVisible()
  })

  test('works from the collapsed sidebar and with the keyboard', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Collapse sidebar' }).click()
    const label = settingsButton(page).locator('.nav-label')
    await expect(label).toHaveCSS('opacity', '0')

    await nav(page).getByRole('button', { name: 'Expand sidebar' }).focus()
    await page.keyboard.press('Shift+Tab')
    await expect(settingsButton(page)).toBeFocused()
    await expect(label).toHaveCSS('opacity', '1')
    await page.keyboard.press('Enter')
    await expect(heading(page)).toBeVisible()
    await expect(settingsButton(page)).toHaveAttribute('aria-current', 'page')
  })
})

test.describe('REQ-UI-004: preferences without storage', () => {
  test('a preference works for the session and is back to its default after a reload', async ({ page }) => {
    // Storage that refuses every access, as with blocked site data.
    await page.addInitScript(() => {
      const blocked = () => {
        throw new DOMException('blocked', 'SecurityError')
      }
      Object.defineProperty(window, 'localStorage', { get: blocked, configurable: true })
    })
    await page.goto('/')
    await expect(nav(page).getByRole('button', { name: 'Sources' })).toHaveAttribute('aria-current', 'page')

    // The sidebar choice goes through the same preferences helper as the Settings options.
    await nav(page).getByRole('button', { name: 'Collapse sidebar' }).click()
    await expect(nav(page).getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
    await settingsButton(page).click()
    await expect(heading(page)).toBeVisible()
    await expect(nav(page).getByRole('button', { name: 'Expand sidebar' })).toBeVisible()

    await page.reload()
    await expect(nav(page).getByRole('button', { name: 'Collapse sidebar' })).toBeVisible()
  })
})

test.describe('REQ-UI-017: keyboard shortcuts list', () => {
  test('opens from Settings, lists every key as a key cap, and closes with Escape or ×', async ({ page }) => {
    await page.goto('/')
    await settingsButton(page).click()
    const keyboard = page.getByRole('region', { name: 'Keyboard' })
    await keyboard.getByRole('button', { name: 'Show' }).click()
    const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
    await expect(dialog.getByRole('heading', { level: 3 })).toHaveText(['Playback', 'Volume', 'Navigation'])
    await expect(dialog.locator('kbd')).toHaveText(['Space', '←', '→', '↑', '↓', 'Alt', '←', 'Alt', '→'])
    // REQ-UI-021
    await expect(dialog.getByRole('region', { name: 'Navigation' })).toContainText('Go back')
    await expect(dialog.getByRole('region', { name: 'Playback' })).toContainText('Play or pause')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)

    await keyboard.getByRole('button', { name: 'Show' }).click()
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toHaveCount(0)
  })

  test('is not offered on phones', async ({ page }) => {
    await addFixtureLibrary(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('.tab-bar').getByRole('button', { name: 'More' }).click()
    await page.getByRole('menuitem', { name: 'Settings' }).click()
    await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Appearance' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Keyboard' })).toHaveCount(0)
  })
})

test.describe('REQ-UI-027: compact settings page', () => {
  test('each option is one row, name left and control right, with no help text', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/')
    await settingsButton(page).click()
    await expect(heading(page)).toBeVisible()
    const options = page.locator('.settings-view .option')
    expect(await options.count()).toBeGreaterThan(3)
    for (const option of await options.all()) {
      const label = (await option.locator('.option-label').boundingBox())!
      const control = (await option.locator('.choice-group, .switch, button').first().boundingBox())!
      // Same row: the two overlap vertically; the control sits to the right of the name.
      expect(control.y).toBeLessThan(label.y + label.height)
      expect(label.y).toBeLessThan(control.y + control.height)
      expect(control.x).toBeGreaterThan(label.x + label.width)
    }
    await expect(page.locator('.settings-view .option-description')).toHaveCount(0)
  })
})
