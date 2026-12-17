import { expect, test, type Locator, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown, songList } from './helpers/setup'

/**
 * REQ-UI-014 (row states), REQ-UI-015 (on/off buttons), REQ-UI-016 (text on the accent), dark and light theme.
 * Colors are read as computed by the browser, and contrast is measured as WCAG defines it.
 */

const row = (page: Page, title: string) => songList(page).getByRole('listitem').filter({ hasText: title }).first()
const rowOf = (checkbox: Locator) => checkbox.locator('xpath=ancestor::*[contains(@class, "song-row")][1]')

/** The color a row shows: its background overlay drawn over the page. */
function rowColor(el: Locator) {
  return el.evaluate((node) => {
    const style = getComputedStyle(node)
    const page = getComputedStyle(document.body).backgroundColor
    const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number)
    const [pr, pg, pb] = parse(page)
    const overlay = /linear-gradient\((rgba?\([^)]*\))/.exec(style.backgroundImage)?.[1]
    if (!overlay) return [pr!, pg!, pb!]
    const [r, g, b, a = 1] = parse(overlay)
    return [r! * a + pr! * (1 - a), g! * a + pg! * (1 - a), b! * a + pb! * (1 - a)]
  })
}

const pageColor = (page: Page) =>
  page.evaluate(() => (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number))

const cssColor = (el: Locator, prop: 'color' | 'backgroundColor') =>
  el.evaluate((node, p) => (getComputedStyle(node)[p].match(/[\d.]+/g) ?? []).slice(0, 3).map(Number), prop)

function contrast(a: number[], b: number[]) {
  const lum = (c: number[]) => {
    const [r, g, bl] = c.map((v) => {
      const s = v / 255
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!
  }
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

async function playSunrise(page: Page) {
  await nav(page).getByRole('button', { name: 'Songs' }).click()
  await slowDown(page)
  await page.getByRole('button', { name: 'Play Sunrise' }).click()
  await expect(nowPlaying(page)).toHaveText('Sunrise')
}

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

for (const colorScheme of ['dark', 'light'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme })
    })

    test('REQ-UI-014: hover, selected and playing rows each look different, with readable text', async ({ page }) => {
      await playSunrise(page)
      const playing = row(page, 'Sunrise')
      const bg = await pageColor(page)

      // Playing: no background, the title and track number in the accent.
      await page.mouse.move(0, 0)
      expect(await rowColor(playing)).toEqual(bg)
      const accent = await cssColor(playing.locator('.song-title'), 'color')
      await expect(playing.locator('.equalizer')).toBeVisible()

      // Hover: a neutral overlay, visible against the page; secondary text takes the text color.
      const other = row(page, 'Dusk')
      await other.hover()
      const hover = await rowColor(other)
      expect(contrast(hover, bg)).toBeGreaterThanOrEqual(1.1)
      const text = await cssColor(other.locator('.song-title'), 'color')
      expect(await cssColor(other.locator('.song-artist'), 'color')).toEqual(text)

      // Selected: stronger than hover, and the playing row keeps its signal while selected.
      await page.getByRole('button', { name: 'Select', exact: true }).click()
      await songList(page).getByRole('checkbox', { name: 'Select Sunrise' }).click()
      await page.mouse.move(0, 0)
      const selectedPlaying = rowOf(songList(page).getByRole('checkbox', { name: 'Select Sunrise' }))
      const selected = await rowColor(selectedPlaying)
      expect(contrast(selected, bg)).toBeGreaterThan(contrast(hover, bg))
      expect(contrast(selected, hover)).toBeGreaterThanOrEqual(1.1)
      const title = await cssColor(selectedPlaying.locator('.song-title'), 'color')
      expect(title).toEqual(accent)
      expect(contrast(title, selected)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(await cssColor(selectedPlaying.locator('.col-duration'), 'color'), selected)).toBeGreaterThanOrEqual(4.5)
    })

    test('REQ-UI-015: an on/off button is muted while off, in the accent with a dot while on', async ({ page }) => {
      await playSunrise(page)
      const shuffle = player(page).getByRole('button', { name: 'Shuffle' })
      const dot = (el: Locator) => el.evaluate((node) => getComputedStyle(node, '::after').content)
      await page.mouse.move(0, 0)
      const off = await cssColor(shuffle, 'color')
      const text = await cssColor(page.locator('body'), 'color')
      expect(off).not.toEqual(text)
      expect(await dot(shuffle)).toBe('none')
      expect(contrast(off, await pageColor(page))).toBeGreaterThanOrEqual(3)

      await shuffle.click()
      await expect(shuffle).toHaveAttribute('aria-pressed', 'true')
      await page.mouse.move(0, 0)
      const on = await cssColor(shuffle, 'color')
      expect(on).toEqual(await cssColor(row(page, 'Sunrise').locator('.song-title'), 'color'))
      expect(await dot(shuffle)).not.toBe('none')

      // Every on/off button of the bar follows the same rule.
      for (const name of ['Shuffle', 'Queue', 'Lyrics']) {
        await expect(player(page).getByRole('button', { name, exact: true })).toHaveClass(/\btoggle\b/)
      }
      await expect(player(page).getByRole('button', { name: /^Sound:/ })).toHaveClass(/\btoggle\b/)
    })

    test('REQ-UI-016: text and marks on the accent keep 4.5:1', async ({ page }) => {
      await nav(page).getByRole('button', { name: 'Songs' }).click()
      await page.getByRole('button', { name: 'Select', exact: true }).click()
      const box = songList(page).getByRole('checkbox', { name: 'Select Sunrise' })
      await box.click()
      const accent = await cssColor(box, 'backgroundColor')
      const mark = await box.evaluate((node) => getComputedStyle(node).backgroundImage)
      const stroke = /stroke='([^']+)'/.exec(decodeURIComponent(mark))?.[1]
      const onAccent = stroke === 'white' ? [255, 255, 255] : [0x12, 0x12, 0x16]
      expect(contrast(accent, onAccent)).toBeGreaterThanOrEqual(4.5)
      expect(stroke).toBe(colorScheme === 'dark' ? '#121216' : 'white')
    })
  })
}
