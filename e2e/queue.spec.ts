import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown } from './helpers/setup'

/** REQ-PLAY-016: the queue panel as one list, the playing song highlighted, a Play icon over a hovered cover. */

const queue = (page: Page) => page.getByRole('complementary', { name: 'Queue' })
const entry = (page: Page, title: string) => queue(page).getByRole('listitem').filter({ hasText: title }).first()
const coverIcon = (page: Page, title: string) => entry(page, title).locator('.queue-cover-icon')
const visible = (page: Page, title: string, part: string) =>
  coverIcon(page, title).evaluate((icon, sel) => {
    const el = sel === 'icon' ? icon : icon.querySelector(sel)
    if (!el) return false
    const style = getComputedStyle(el)
    return style.display !== 'none' && getComputedStyle(icon).opacity === '1'
  }, part)

async function playAlbum(page: Page, songTitle: string) {
  await nav(page).getByRole('button', { name: 'Albums' }).click()
  await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: 'First Light', exact: true }).click()
  await slowDown(page)
  await page.getByRole('list', { name: 'Album songs' }).getByRole('button', { name: `Play ${songTitle}` }).click()
  await expect(nowPlaying(page)).toHaveText(songTitle)
}

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-PLAY-016: queue as one list', () => {
  test('one list without headings; played songs look like the others; the playing song is highlighted', async ({ page }) => {
    await playAlbum(page, 'Sunrise')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await entry(page, 'Noon').getByRole('button', { name: /^Noon/ }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')

    await expect(queue(page).getByRole('heading', { level: 3 })).toHaveCount(0)
    await expect(queue(page).getByRole('listitem')).toHaveCount(4)
    await expect(queue(page).locator('.queue-title')).toHaveText(['Sunrise', 'Morning', 'Noon', 'Dusk'])
    await page.mouse.move(0, 0)
    const style = (title: string) =>
      entry(page, title)
        .locator('.queue-title')
        .evaluate((el) => `${getComputedStyle(el).color} ${getComputedStyle(el).fontWeight}`)
    // Played (Sunrise) and next (Dusk) look the same; the playing song differs.
    expect(await style('Sunrise')).toBe(await style('Dusk'))
    expect(await style('Noon')).not.toBe(await style('Dusk'))
    await expect(entry(page, 'Noon')).toHaveAttribute('aria-current', 'true')
    expect(await visible(page, 'Noon', '.equalizer')).toBe(true)
    await expect(queue(page).locator('.queue-added')).toHaveCount(0)
  })

  test('a hovered song shows a Play icon over its cover; the playing song shows Pause and pauses on click', async ({ page }) => {
    await playAlbum(page, 'Sunrise')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await page.mouse.move(0, 0)
    expect(await visible(page, 'Dusk', 'icon')).toBe(false)
    await entry(page, 'Dusk').hover()
    expect(await visible(page, 'Dusk', 'svg')).toBe(true)

    await entry(page, 'Sunrise').hover()
    expect(await visible(page, 'Sunrise', 'svg')).toBe(true)
    expect(await visible(page, 'Sunrise', '.equalizer')).toBe(false)
    await entry(page, 'Sunrise').getByRole('button', { name: /^Sunrise/ }).click()
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    await expect(nowPlaying(page)).toHaveText('Sunrise')

    // Another song plays on click.
    await entry(page, 'Dusk').getByRole('button', { name: /^Dusk/ }).click()
    await expect(nowPlaying(page)).toHaveText('Dusk')
  })

  test('Play next and Add to queue keep their places, with no labels, also after a reload', async ({ page }) => {
    await playAlbum(page, 'Sunrise')
    await page.getByRole('button', { name: 'More options for Dusk' }).click()
    await page.getByRole('menuitem', { name: 'Play next' }).click()
    await page.getByRole('button', { name: 'More options for Morning' }).click()
    await page.getByRole('menuitem', { name: 'Add to queue' }).click()
    await player(page).getByRole('button', { name: 'Queue' }).click()
    const titles = ['Sunrise', 'Dusk', 'Morning', 'Noon', 'Dusk', 'Morning']
    await expect(queue(page).locator('.queue-title')).toHaveText(titles)
    await expect(queue(page).getByText('Added', { exact: true })).toHaveCount(0)

    await page.reload()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(queue(page).locator('.queue-title')).toHaveText(titles)
  })

  test('opens scrolled so the playing song is near the top', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await slowDown(page)
    await page.setViewportSize({ width: 1280, height: 420 })
    const rows = page.getByRole('list', { name: 'Songs' }).getByRole('listitem')
    const count = await rows.count()
    await rows.nth(Math.floor(count / 2)).getByRole('button', { name: /^Play / }).click({ force: true })
    await player(page).getByRole('button', { name: 'Queue' }).click()
    const list = queue(page).locator('ol')
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    // The playing song is the second visible row (the one before it stays in view), unless the list ends first.
    const { top, rowHeight, atEnd } = await list.evaluate((el) => {
      const current = el.querySelector<HTMLElement>('[aria-current="true"]')!
      return {
        top: current.getBoundingClientRect().top - el.getBoundingClientRect().top,
        rowHeight: current.offsetHeight,
        atEnd: Math.abs(el.scrollTop + el.clientHeight - el.scrollHeight) < 2,
      }
    })
    expect(Math.abs(top - rowHeight) < 2 || (top > 0 && atEnd)).toBe(true)
  })
})
