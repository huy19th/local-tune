import { expect, test, type Page } from '@playwright/test'
import { installFsStubs } from './helpers/fs-stubs'

const LIGHT_BG = 'rgb(255, 255, 255)'
const DARK_BG = 'rgb(18, 18, 18)'
const LIGHT_COLOR = '#ffffff'
const DARK_COLOR = '#121212'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const themeGroup = (page: Page) => page.getByRole('radiogroup', { name: 'Theme' })

async function openSettings(page: Page) {
  await nav(page).getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(themeGroup(page)).toBeVisible()
}

async function chooseTheme(page: Page, label: 'System' | 'Light' | 'Dark') {
  await themeGroup(page).locator('label', { hasText: label }).click()
  await expect(themeGroup(page).getByRole('radio', { name: label })).toBeChecked()
}

/** The page and sidebar backgrounds, `color-scheme`, `data-theme` and the theme-color tags, as the page has them now. */
const themeState = (page: Page) =>
  page.evaluate(() => {
    const root = document.documentElement
    const nav = document.querySelector('.nav')
    return {
      dataTheme: root.getAttribute('data-theme'),
      bg: getComputedStyle(document.body).backgroundColor,
      colorScheme: getComputedStyle(root).colorScheme,
      navBg: nav ? getComputedStyle(nav).backgroundColor : null,
      themeColors: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute('content')),
    }
  })

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
  await page.goto('/')
  await expect(nav(page).getByRole('button', { name: 'Sources' })).toHaveAttribute('aria-current', 'page')
})

test.describe('REQ-UI-005: choose light, dark or system theme', () => {
  test('Light and Dark apply at once, whatever the system setting, and System is the default', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await openSettings(page)
    await expect(themeGroup(page).getByRole('radio')).toHaveCount(3)
    await expect(themeGroup(page).getByRole('radio', { name: 'System' })).toBeChecked()

    await chooseTheme(page, 'Dark')
    expect(await themeState(page)).toEqual({
      dataTheme: 'dark',
      bg: DARK_BG,
      colorScheme: 'dark',
      navBg: 'rgb(28, 28, 28)',
      themeColors: [DARK_COLOR, DARK_COLOR],
    })
    // The player bar and the option controls use the same tokens.
    await expect(page.getByRole('contentinfo', { name: 'Player' })).toHaveCSS('background-color', 'rgb(28, 28, 28)')

    await page.emulateMedia({ colorScheme: 'dark' })
    await chooseTheme(page, 'Light')
    expect(await themeState(page)).toEqual({
      dataTheme: 'light',
      bg: LIGHT_BG,
      colorScheme: 'light',
      navBg: 'rgb(245, 245, 245)',
      themeColors: [LIGHT_COLOR, LIGHT_COLOR],
    })
    await expect(page.getByRole('contentinfo', { name: 'Player' })).toHaveCSS('background-color', 'rgb(245, 245, 245)')
  })

  test('System follows the system setting as it changes, without a reload', async ({ page }) => {
    await openSettings(page)
    await chooseTheme(page, 'Dark')
    await chooseTheme(page, 'System')

    await page.emulateMedia({ colorScheme: 'dark' })
    expect(await themeState(page)).toMatchObject({
      dataTheme: null,
      bg: DARK_BG,
      colorScheme: 'light dark',
      // Each tag back to its own scheme's color: the browser uses the one matching the system setting.
      themeColors: [LIGHT_COLOR, DARK_COLOR],
    })
    await page.emulateMedia({ colorScheme: 'light' })
    expect(await themeState(page)).toMatchObject({ dataTheme: null, bg: LIGHT_BG })
    await page.emulateMedia({ colorScheme: 'dark' })
    expect(await themeState(page)).toMatchObject({ bg: DARK_BG })

    // A chosen theme doesn't follow it.
    await chooseTheme(page, 'Light')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.emulateMedia({ colorScheme: 'dark' })
    expect(await themeState(page)).toMatchObject({ bg: LIGHT_BG, colorScheme: 'light' })
  })

  for (const [theme, system, bg, color] of [
    ['Dark', 'light', DARK_BG, DARK_COLOR],
    ['Light', 'dark', LIGHT_BG, LIGHT_COLOR],
  ] as const) {
    test(`${theme} is remembered and in place before the app starts after a reload (system ${system})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: system })
      await openSettings(page)
      await chooseTheme(page, theme)

      // First paint: the HTML and its inline script only, before the app's script has run.
      await page.route('**/src/main.tsx', (route) => route.abort())
      await page.reload({ waitUntil: 'domcontentloaded' })
      await expect(page.locator('#root')).toBeEmpty()
      expect(await themeState(page)).toMatchObject({
        dataTheme: theme.toLowerCase(),
        themeColors: [color, color],
      })

      // With the app (and its styles) back.
      await page.unroute('**/src/main.tsx')
      await page.reload({ waitUntil: 'domcontentloaded' })
      expect(await themeState(page)).toMatchObject({ dataTheme: theme.toLowerCase(), bg })
      await openSettings(page)
      await expect(themeGroup(page).getByRole('radio', { name: theme })).toBeChecked()
    })
  }
})
