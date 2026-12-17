import { expect, test, type Page } from '@playwright/test'
import { contrastRatio } from '../src/features/accent/color'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown, songList } from './helpers/setup'

/** REQ-LYR-004: the lyrics shown large in the main area, or full screen. */

const panel = (page: Page) => page.getByRole('complementary', { name: 'Lyrics' })
const stage = (page: Page) => page.getByRole('region', { name: 'Large lyrics' })

async function writeOpfsText(page: Page, relPath: string, text: string) {
  await page.evaluate(
    async ([relPath, text]) => {
      const parts = relPath.split('/')
      const name = parts.pop()!
      let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('My Music')
      for (const part of parts) dir = await dir.getDirectoryHandle(part)
      const writable = await (await dir.getFileHandle(name, { create: true })).createWritable()
      await writable.write(text)
      await writable.close()
    },
    [relPath, text] as const,
  )
}

const rgb = (color: string) => {
  const [r, g, b] = color.match(/[\d.]+/g)!.map(Number)
  return { r: r!, g: g!, b: b! }
}

async function expand(page: Page) {
  await player(page).getByRole('button', { name: 'Lyrics', exact: true }).click()
  await panel(page).getByRole('button', { name: 'Expand lyrics' }).click()
  await expect(stage(page)).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-LYR-004: large lyrics view', () => {
  test('shows the lyrics large over the page, follows the player, and goes back to the page where it was', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 520 })
    await writeOpfsText(page, 'The Test Tones/First Light/03 - NOON.lrc', 'First plain line\nSecond plain line\n')
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await slowDown(page)
    const scroller = page.locator('.song-scroll')
    await scroller.evaluate((el) => (el.scrollTop = 60))
    await songList(page).getByRole('button', { name: 'Play Noon' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
    const scrolled = await scroller.evaluate((el) => el.scrollTop)

    await expand(page)
    const line = stage(page).getByText('First plain line')
    await expect(line).toBeVisible()
    const style = await line.evaluate((el) => {
      const s = getComputedStyle(el)
      return { size: parseFloat(s.fontSize), weight: Number(s.fontWeight), align: s.textAlign, color: s.color }
    })
    expect(style.size).toBeGreaterThanOrEqual(30)
    expect(style.weight).toBeGreaterThanOrEqual(700)
    expect(style.align).toMatch(/left|start/)
    const bg = await stage(page).evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(contrastRatio(rgb(style.color), rgb(bg))).toBeGreaterThanOrEqual(4.5)
    // The lyrics panel hides, the player bar stays, the page can't be reached.
    await expect(panel(page)).toBeHidden()
    await expect(player(page)).toBeVisible()
    expect(await page.locator('main').evaluate((el) => el.hasAttribute('inert'))).toBe(true)

    await player(page).getByRole('button', { name: 'Next', exact: true }).click()
    await expect(nowPlaying(page)).not.toHaveText('Noon')
    await expect(stage(page)).toContainText('No lyrics found')

    await page.keyboard.press('Escape')
    await expect(stage(page)).toHaveCount(0)
    await expect(panel(page)).toBeVisible()
    expect(await scroller.evaluate((el) => el.scrollTop)).toBe(scrolled)
    expect(await page.locator('main').evaluate((el) => el.hasAttribute('inert'))).toBe(false)
  })

  test('timed lyrics: the line being sung in the text color, the others muted, all readable', async ({ page }) => {
    await writeOpfsText(page, 'The Test Tones/First Light/01 - Sunrise.lrc', '[00:00.00]Zero\n[00:00.40]Four\n[00:00.80]Eight\n')
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await slowDown(page)
    await songList(page).getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expand(page)
    const current = stage(page).locator('li[aria-current="true"] > span')
    await expect(current).toHaveText('Zero')
    const bg = rgb(await stage(page).evaluate((el) => getComputedStyle(el).backgroundColor))
    for (const span of await stage(page).locator('.lyrics-timed li > span').all()) {
      const color = rgb(await span.evaluate((el) => getComputedStyle(el).color))
      expect(contrastRatio(color, bg)).toBeGreaterThanOrEqual(4.5)
    }
    // Lines are not buttons here.
    await expect(stage(page).locator('.lyrics-timed button')).toHaveCount(0)
    await stage(page).getByRole('button', { name: 'Close large lyrics' }).click()
    await expect(stage(page)).toHaveCount(0)
  })

  test('with "Accent from cover art" on, the background takes the cover’s color, every line still readable', async ({ page }) => {
    await writeOpfsText(page, 'The Test Tones/First Light/03 - NOON.lrc', 'First plain line\nSecond plain line\n')
    await nav(page).getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('switch', { name: 'Accent from cover art' }).click()
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await slowDown(page)
    await songList(page).getByRole('button', { name: 'Play Noon' }).click()
    await expand(page)
    await expect.poll(() => stage(page).getAttribute('data-tint')).not.toBeNull()
    const bg = rgb(await stage(page).evaluate((el) => getComputedStyle(el).backgroundColor))
    for (const el of [stage(page).getByText('First plain line'), stage(page).locator('.lyrics-stage-song')]) {
      const color = rgb(await el.evaluate((node) => getComputedStyle(node).color))
      expect(contrastRatio(color, bg)).toBeGreaterThanOrEqual(4.5)
    }
  })

  test('full screen, and back', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await slowDown(page)
    await songList(page).getByRole('button', { name: 'Play Noon' }).click()
    await expand(page)
    await stage(page).getByRole('button', { name: 'Full screen' }).click()
    await expect.poll(() => page.evaluate(() => document.fullscreenElement?.getAttribute('aria-label'))).toBe('Large lyrics')
    await expect(stage(page).getByRole('button', { name: 'Exit full screen' })).toBeVisible()
    await stage(page).getByRole('button', { name: 'Exit full screen' }).click()
    await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull()
    await expect(stage(page)).toBeVisible()
  })

  test('not offered on phones', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('.tab-bar').getByRole('button', { name: 'Songs' }).click()
    await songList(page).getByRole('button', { name: 'Play Noon' }).click()
    await player(page).getByRole('button', { name: 'Open player' }).click()
    await page.getByRole('dialog', { name: 'Now playing' }).getByRole('button', { name: 'Lyrics', exact: true }).click()
    await expect(panel(page)).toBeVisible()
    await expect(panel(page).getByRole('button', { name: 'Close lyrics' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Expand lyrics' })).toHaveCount(0)
  })
})
