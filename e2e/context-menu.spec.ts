import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown, songList } from './helpers/setup'

/** REQ-LIB-009: right-click menu on songs, selections, album cards and queue entries. */

const row = (page: Page, title: string) => songList(page).getByRole('listitem').filter({ hasText: title }).first()
const menu = (page: Page) => page.getByRole('menu')
const queue = (page: Page) => page.getByRole('complementary', { name: 'Queue' })
const queueTitles = (page: Page) => queue(page).locator('.queue-title')
const toast = (page: Page) => page.locator('.toast')

async function playSunrise(page: Page) {
  await nav(page).getByRole('button', { name: 'Songs' }).click()
  await slowDown(page)
  await page.getByRole('button', { name: 'Play Sunrise' }).click()
  await expect(nowPlaying(page)).toHaveText('Sunrise')
}

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-LIB-009: right-click menu', () => {
  test('a song row opens its "More options" menu at the pointer, and keeps its hover look', async ({ page }) => {
    await playSunrise(page)
    const dusk = row(page, 'Dusk')
    await dusk.locator('.song-title').click({ button: 'right' })
    // Measured after the click, which scrolled the row into view.
    const box = (await dusk.locator('.song-title').boundingBox())!
    await expect(menu(page)).toHaveAccessibleName('Options for Dusk')
    await expect(menu(page).getByRole('menuitem')).toHaveText(['Play next', 'Add to queue', 'Add to playlist', 'Edit tags'])
    const at = (await menu(page).boundingBox())!
    // One corner at the pointer: flipped left or up where the window has no room.
    const [px, py] = [box.x + box.width / 2, box.y + box.height / 2]
    expect(Math.min(Math.abs(at.x - px), Math.abs(at.x + at.width - px))).toBeLessThan(2)
    expect(Math.min(Math.abs(at.y - py), Math.abs(at.y + at.height - py))).toBeLessThan(2)
    await page.mouse.move(0, 0)
    await expect(dusk).toHaveClass(/menu-open/)

    await menu(page).getByRole('menuitem', { name: 'Play next' }).click()
    await expect(toast(page)).toHaveText(/“Dusk” will play next\./)
    await expect(menu(page)).toHaveCount(0)
    await expect(dusk).not.toHaveClass(/menu-open/)
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(queue(page).locator('[aria-current="true"] + .queue-entry .queue-title')).toHaveText('Dusk')
  })

  test('Escape and a click elsewhere close it; Add to playlist turns it into the playlist menu', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await row(page, 'Dusk').locator('.col-duration').click({ button: 'right' })
    await page.keyboard.press('Escape')
    await expect(menu(page)).toHaveCount(0)

    await row(page, 'Dusk').locator('.col-duration').click({ button: 'right' })
    await page.getByRole('heading', { level: 1 }).click()
    await expect(menu(page)).toHaveCount(0)

    await row(page, 'Dusk').locator('.col-duration').click({ button: 'right' })
    await menu(page).getByRole('menuitem', { name: 'Add to playlist' }).click()
    await expect(menu(page)).toHaveAccessibleName('Add to playlist')
    await expect(menu(page).getByRole('menuitem', { name: 'New playlist…' })).toBeVisible()
  })

  test('a row of a selection of several songs opens the selection’s menu; a row outside it, its own', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await songList(page).getByRole('checkbox', { name: 'Select Sunrise' }).click()
    await songList(page).getByRole('checkbox', { name: 'Select Dusk' }).click()

    await row(page, 'Dusk').locator('.col-duration').click({ button: 'right' })
    await expect(menu(page)).toHaveAccessibleName('Options for 2 selected songs')
    await expect(menu(page).getByRole('menuitem')).toHaveText(['Play next', 'Add to queue', 'Add to playlist', 'Edit tags'])
    await menu(page).getByRole('menuitem', { name: 'Add to queue' }).click()
    await expect(toast(page)).toHaveText(/Added 2 songs to the queue\./)

    await row(page, 'Noon').locator('.col-duration').click({ button: 'right' })
    await expect(menu(page)).toHaveAccessibleName('Options for Noon')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('toolbar', { name: 'Selected songs' })).toContainText('2 selected')
  })

  test('an album card opens Play, Play next, Add to queue and Add to playlist for its songs', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await slowDown(page)
    const card = page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: 'First Light', exact: true })
    await card.click({ button: 'right' })
    await expect(menu(page)).toHaveAccessibleName('Options for First Light')
    await expect(menu(page).getByRole('menuitem')).toHaveText(['Play', 'Play next', 'Add to queue', 'Add to playlist'])
    await expect(page.locator('.card.menu-open')).toContainText('First Light')
    await menu(page).getByRole('menuitem', { name: 'Play', exact: true }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    // Still on the Albums view: the right-click didn't open the album.
    await expect(page.getByRole('list', { name: 'Albums' })).toBeVisible()
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(queueTitles(page)).toHaveText(['Sunrise', 'Morning', 'Noon', 'Dusk'])
  })

  test('a queue entry opens Play next, Remove from queue and Add to playlist', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: 'First Light', exact: true }).click()
    await slowDown(page)
    await page.getByRole('button', { name: 'Play album' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await player(page).getByRole('button', { name: 'Queue' }).click()

    const entry = (title: string) => queue(page).getByRole('listitem').filter({ hasText: title })
    await entry('Sunrise').click({ button: 'right' })
    await expect(menu(page).getByRole('menuitem')).toHaveText(['Play next', 'Remove from queue', 'Add to playlist'])
    await expect(menu(page).getByRole('menuitem', { name: 'Play next' })).toBeDisabled() // the current song
    await page.keyboard.press('Escape')

    await entry('Dusk').click({ button: 'right' })
    await menu(page).getByRole('menuitem', { name: 'Play next' }).click()
    await expect(queueTitles(page)).toHaveText(['Sunrise', 'Dusk', 'Morning', 'Noon'])
    await entry('Morning').click({ button: 'right' })
    await menu(page).getByRole('menuitem', { name: 'Remove from queue' }).click()
    await expect(queueTitles(page)).toHaveText(['Sunrise', 'Dusk', 'Noon'])
    await expect(nowPlaying(page)).toHaveText('Sunrise')
  })

  test('elsewhere the browser keeps its own menu', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    const prevented = (selector: string) =>
      page.evaluate((sel) => {
        const el = document.querySelector(sel)!
        const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
        el.dispatchEvent(event)
        return event.defaultPrevented
      }, selector)
    expect(await prevented('h1')).toBe(false)
    expect(await prevented('footer')).toBe(false)
    expect(await prevented('.song-list .song-row .col-duration')).toBe(true)
    await page.keyboard.press('Escape')
  })
})
