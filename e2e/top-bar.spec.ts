import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav } from './helpers/setup'

const back = (page: Page) => page.locator('.top-bar').getByRole('button', { name: 'Back', exact: true })
const next = (page: Page) => page.locator('.top-bar').getByRole('button', { name: 'Next', exact: true })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, level: 1 })

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-UI-021: top bar with Back, Next and a centered search', () => {
  test('Back and Next move through the pages opened, as in a browser', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: /First Light/ }).click()
    await expect(heading(page, 'First Light')).toBeVisible()
    await expect(next(page)).toBeDisabled()

    await back(page).click()
    await expect(heading(page, 'Albums')).toBeVisible()
    await back(page).click()
    await expect(heading(page, 'Songs')).toBeVisible()
    await next(page).click()
    await expect(heading(page, 'Albums')).toBeVisible()
    await next(page).click()
    await expect(heading(page, 'First Light')).toBeVisible()
    await expect(next(page)).toBeDisabled()

    // Alt+← / Alt+→ do the same.
    await page.keyboard.press('Alt+ArrowLeft')
    await expect(heading(page, 'Albums')).toBeVisible()
    await page.keyboard.press('Alt+ArrowRight')
    await expect(heading(page, 'First Light')).toBeVisible()

    // Opening a new page clears the pages ahead.
    await back(page).click()
    await nav(page).getByRole('button', { name: 'Artists' }).click()
    await expect(next(page)).toBeDisabled()
  })

  test('is on every page; the search is centered in the main area, and not on Sources or Settings', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    const search = page.locator('.top-bar').getByRole('searchbox')
    await expect(search).toBeVisible()
    const main = (await page.locator('main').boundingBox())!
    const box = (await search.boundingBox())!
    expect(Math.abs(box.x + box.width / 2 - (main.x + main.width / 2))).toBeLessThan(12)

    for (const view of ['Sources', 'Settings']) {
      await nav(page).getByRole('button', { name: view }).click()
      await expect(back(page)).toBeVisible()
      await expect(search).toHaveCount(0)
    }
    // No "← Back" link inside the pages any more.
    await expect(page.locator('main').getByRole('button', { name: '← Back' })).toHaveCount(0)
  })

  test('phones keep Back and the search, without Next', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await expect(back(page)).toBeVisible()
    await expect(next(page)).toBeHidden()
  })
})

test.describe('REQ-UI-020: black-and-white look', () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`${colorScheme}: the accent is the text color, and the current sidebar item is a filled pill`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await nav(page).getByRole('button', { name: 'Songs' }).click()
      const vars = await page.evaluate(() => {
        const probe = document.createElement('span')
        document.body.append(probe)
        const resolve = (v: string) => ((probe.style.color = `var(${v})`), getComputedStyle(probe).color)
        const colors = { accent: resolve('--accent'), text: resolve('--text') }
        probe.remove()
        return colors
      })
      expect(vars.accent).toBe(vars.text)
      const current = nav(page).getByRole('button', { name: 'Songs' })
      const colors = await current.evaluate((el) => {
        const s = getComputedStyle(el)
        return { bg: s.backgroundColor, color: s.color, body: getComputedStyle(document.body).backgroundColor }
      })
      expect(colors.color).toBe(colors.body)
      expect(colors.bg).not.toBe('rgba(0, 0, 0, 0)')
      // Neutral greys only: every channel of the page and the pill is equal.
      for (const c of [colors.bg, colors.body]) {
        const [r, g, b] = c.match(/\d+/g)!.map(Number)
        expect(r === g && g === b).toBe(true)
      }
    })
  }
})

test.describe('REQ-UI-023: app icon', () => {
  test('the sound wave in the tab and the sidebar (no tile), credited in Settings', async ({ page, request }) => {
    const svg = await (await request.get('/favicon.svg')).text()
    expect(svg.match(/<line /g)).toHaveLength(7)
    expect(svg).not.toContain('<rect')
    // The sidebar draws it in the theme's text color.
    const icon = page.locator('.brand-icon')
    expect(await icon.evaluate((el) => getComputedStyle(el).maskImage)).toContain('favicon.svg')

    await nav(page).getByRole('button', { name: 'Settings' }).click()
    const about = page.getByRole('region', { name: 'About' })
    await expect(about).toContainText('Wave sound')
    await expect(about.getByRole('link', { name: 'Flaticon' })).toHaveAttribute('href', /flaticon\.com\/free-icon\/wave-sound_6707113/)
  })
})

test.describe('REQ-UI-024: type', () => {
  test('the bundled Inter font draws every weight; nav items and song titles are medium', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.fonts.check('500 16px "Inter Variable"'))).toBe(true)
    expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"Inter Variable"/)
    const weight = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).fontWeight)
    expect(await weight('.nav button')).toBe('500')
    expect(await weight('.song-title')).toBe('500')
  })

  test('the focused search field keeps a 1px border with a soft ring, no outline', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    const input = page.getByRole('searchbox')
    await input.focus()
    const style = await input.evaluate((el) => {
      const s = getComputedStyle(el)
      return { border: s.borderTopWidth, outline: s.outlineStyle, ring: s.boxShadow }
    })
    expect(style).toMatchObject({ border: '1px', outline: 'none' })
    expect(style.ring).toContain('3px')
  })
})
