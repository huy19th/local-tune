import { expect, test, type Locator, type Page } from '@playwright/test'
import { installFsStubs } from './helpers/fs-stubs'
import { addFixtureLibrary, nav, nowPlaying, player, showAllPlayerButtons, slowDown, songList } from './helpers/setup'

const PHONE = { width: 390, height: 844 }
const tabBar = (page: Page) => page.locator('.tab-bar')
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Now playing' })
const openPlayer = (page: Page) => player(page).getByRole('button', { name: 'Open player' })

/** Visible buttons, menu items, checkboxes and sliders under `scope` smaller than 44 × 44px. */
const smallTargets = (scope: Locator) =>
  scope.evaluate((root) =>
    [...root.querySelectorAll('button, [role="menuitem"], [role="menuitemradio"], input[type="checkbox"], input[type="range"], .choice')]
      // The artist name under a song's title is covered by the row's play button (tapping it plays the row);
      // a switch keeps its look with a taller hit area of its own.
      .filter((el) => el.checkVisibility() && !el.matches('.song-link, .switch'))
      .map((el) => {
        const { width, height } = el.getBoundingClientRect()
        return { name: el.getAttribute('aria-label') ?? el.textContent?.trim(), width, height }
      })
      .filter(({ width, height }) => width < 43.5 || height < 43.5),
  )

test.describe('REQ-UI-012: mobile layout with a bottom tab bar', () => {
  test.use({ viewport: PHONE, hasTouch: true })

  test('no tab bar on the welcome screen', async ({ page }) => {
    await installFsStubs(page)
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Choose music folder' })).toBeVisible()
    await expect(nav(page)).toBeHidden()
    await expect(tabBar(page)).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width)
  })

  test.describe('with a library', () => {
    test.beforeEach(async ({ page }) => {
      await addFixtureLibrary(page)
    })

    test('the tab bar replaces the sidebar, reaches every page and marks the current one', async ({ page }) => {
      await expect(page.locator('nav.nav')).toBeHidden()
      const bar = tabBar(page)
      await expect(bar).toBeVisible()
      await expect(bar).toHaveAccessibleName('Main')
      await expect(bar.getByRole('button')).toHaveText(['Songs', 'Albums', 'Artists', 'Playlists', 'More'])
      // Fixed at the bottom, the compact player just above it.
      const barBox = (await bar.boundingBox())!
      expect(barBox.y + barBox.height).toBeCloseTo(PHONE.height, 0)
      const playerBox = (await player(page).boundingBox())!
      expect(playerBox.y + playerBox.height).toBeCloseTo(barBox.y, 0)

      // On Sources after adding the folder: one of the "More" pages.
      const more = bar.getByRole('button', { name: 'More' })
      await expect(more).toHaveAttribute('aria-current', 'page')

      await bar.getByRole('button', { name: 'Albums' }).tap()
      await expect(page.getByRole('heading', { name: 'Albums', level: 1 })).toBeVisible()
      await expect(bar.getByRole('button', { name: 'Albums' })).toHaveAttribute('aria-current', 'page')
      await expect(more).not.toHaveAttribute('aria-current')

      // An album page stays under Albums.
      await page.getByRole('button', { name: 'First Light', exact: true }).first().tap()
      await expect(page.getByRole('heading', { name: 'First Light', level: 1 })).toBeVisible()
      await expect(bar.getByRole('button', { name: 'Albums' })).toHaveAttribute('aria-current', 'page')

      for (const view of ['Favorites', 'Settings', 'Sources']) {
        await more.tap()
        await expect(more).toHaveAttribute('aria-expanded', 'true')
        const menu = page.getByRole('menu', { name: 'More pages' })
        await expect(menu.getByRole('menuitem')).toHaveText(['Favorites', 'Sources', 'Settings'])
        await menu.getByRole('menuitem', { name: view }).tap()
        await expect(menu).toBeHidden()
        await expect(page.getByRole('heading', { name: view, level: 1 })).toBeVisible()
        await expect(more).toHaveAttribute('aria-current', 'page')
      }

      await bar.getByRole('button', { name: 'Songs' }).tap()
      await expect(bar.getByRole('button', { name: 'Songs' })).toHaveAttribute('aria-current', 'page')
      await expect(more).not.toHaveAttribute('aria-current')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width)
    })

    test('song lists show title, artist and duration; tapping a row plays it; its menu stays reachable', async ({ page }) => {
      await tabBar(page).getByRole('button', { name: 'Songs' }).tap()
      const rows = songList(page).getByRole('listitem')
      await expect(rows).toHaveCount(9)
      const sunrise = rows.filter({ hasText: 'Sunrise' })
      await expect(sunrise.locator('.song-title')).toBeVisible()
      await expect(sunrise.locator('.song-artist')).toHaveText('The Test Tones')
      await expect(sunrise.locator('.col-duration')).toHaveText('0:01')
      await expect(sunrise.locator('.col-album')).toBeHidden()
      await expect(page.getByRole('button', { name: 'Sort by album' })).toBeHidden()
      await expect(page.getByRole('button', { name: 'Sort by title' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Sort by duration' })).toBeVisible()
      // Full width: the row spans the page less its side padding.
      expect((await sunrise.boundingBox())!.width).toBeGreaterThan(PHONE.width - 40)

      await slowDown(page)
      // On the title: a tap on the row plays it (REQ-LIB-014).
      await sunrise.tap({ position: { x: 120, y: 34 } })
      await expect(nowPlaying(page)).toHaveText('Sunrise')
      await expect(sunrise).toHaveAttribute('aria-current', 'true')

      const menuButton = sunrise.getByRole('button', { name: 'More options for Sunrise' })
      await expect(menuButton).toBeVisible()
      await menuButton.tap()
      const menu = page.getByRole('menu', { name: 'Options for Sunrise' })
      await expect(menu.getByRole('menuitem', { name: 'Play next' })).toBeVisible()
      await menu.getByRole('menuitem', { name: 'Add to queue' }).tap()
      await expect(page.getByText('Added “Sunrise” to the queue.')).toBeVisible()

      // Selection mode brings a checkbox column back.
      await page.getByRole('button', { name: 'Select' }).tap()
      await sunrise.getByRole('checkbox', { name: 'Select Sunrise' }).tap()
      await expect(page.getByRole('toolbar', { name: 'Selected songs' })).toContainText('1 selected')
      await page.getByRole('button', { name: 'Done' }).tap()

      // A playlist's rows: no drag handles, the remove button stays.
      await tabBar(page).getByRole('button', { name: 'Playlists' }).tap()
      await page.getByRole('button', { name: 'New playlist' }).tap()
      await page.getByRole('textbox', { name: 'Name' }).fill('Phone mix')
      await page.getByRole('button', { name: 'Create' }).tap()
      await tabBar(page).getByRole('button', { name: 'Songs' }).tap()
      await sunrise.getByRole('button', { name: 'More options for Sunrise' }).tap()
      await page.getByRole('menuitem', { name: 'Add to playlist' }).tap()
      await page.getByRole('menuitem', { name: /Phone mix/ }).tap()
      await tabBar(page).getByRole('button', { name: 'Playlists' }).tap()
      await page.getByRole('button', { name: /Phone mix/ }).first().tap()
      const entry = page.getByRole('list', { name: 'Playlist songs' }).getByRole('listitem').filter({ hasText: 'Sunrise' })
      await expect(entry.getByRole('button', { name: 'Remove Sunrise from playlist' })).toBeVisible()
      await expect(entry.getByRole('button', { name: 'Reorder Sunrise' })).toBeHidden()
    })

    test('the compact player opens the full-screen player (REQ-UI-026), closed by its chevron, Escape or Back', async ({ page }) => {
      await showAllPlayerButtons(page)
      await page.reload()
      await tabBar(page).getByRole('button', { name: 'Songs' }).tap()
      await slowDown(page)
      await songList(page).getByRole('listitem').filter({ hasText: 'Dusk' }).tap()
      await expect(nowPlaying(page)).toHaveText('Dusk')

      // Compact: cover, title and artist, Play/Pause; nothing else.
      const bar = player(page)
      await expect(bar).toContainText('The Test Tones')
      await expect(bar.getByRole('button', { name: 'Pause' })).toBeVisible()
      await expect(bar.getByRole('slider')).toHaveCount(0)
      await expect(bar.getByRole('button', { name: 'Next' })).toHaveCount(0)
      await bar.getByRole('button', { name: 'Pause' }).tap()
      await expect(bar.getByRole('button', { name: 'Play', exact: true })).toBeVisible()

      await openPlayer(page).tap()
      const dialog = sheet(page)
      await expect(dialog).toBeVisible()
      await expect(openPlayer(page)).toHaveAttribute('aria-expanded', 'true')
      // Over the whole screen, once it has slid up.
      await expect.poll(async () => Math.round((await dialog.boundingBox())!.y)).toBe(0)
      const { x, width, height } = (await dialog.boundingBox())!
      expect([x, Math.round(width), Math.round(height)]).toEqual([0, PHONE.width, PHONE.height])
      await expect(dialog.getByTestId('full-player-title')).toHaveText('Dusk')
      for (const name of ['Shuffle', 'Previous', 'Play', 'Next', 'Loop: off', 'Queue', 'Close player', 'Cover', 'Lyrics', 'Visualizer']) {
        await expect(dialog.getByRole('button', { name, exact: true })).toBeVisible()
      }
      await expect(dialog.getByRole('slider', { name: 'Seek' })).toBeVisible()
      await expect(dialog.getByRole('slider', { name: 'Volume' })).toBeVisible()
      expect(await smallTargets(dialog)).toEqual([])

      // The controls work.
      await dialog.getByRole('button', { name: 'Play', exact: true }).tap()
      await expect(dialog.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
      await dialog.getByRole('button', { name: 'Next' }).tap()
      await expect(dialog.getByTestId('full-player-title')).toHaveText('Morning')
      await dialog.getByRole('button', { name: 'Previous' }).tap()
      await expect(dialog.getByTestId('full-player-title')).toHaveText('Dusk')
      await dialog.getByRole('button', { name: 'Shuffle' }).tap()
      await expect(dialog.getByRole('button', { name: 'Shuffle' })).toHaveAttribute('aria-pressed', 'true')
      await dialog.getByRole('button', { name: 'Loop: off' }).tap()
      await expect(dialog.getByRole('button', { name: 'Loop: list' })).toBeVisible()
      await dialog.getByRole('slider', { name: 'Volume' }).fill('0.5')
      await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.volume)).toBeCloseTo(0.5)

      // Menus open inside the full-screen player; Escape closes only the menu.
      await dialog.getByRole('button', { name: /^Playback speed/ }).tap()
      await dialog.getByRole('menu', { name: 'Playback speed' }).getByRole('menuitemradio', { name: '1.5x' }).tap()
      await expect(dialog.getByRole('button', { name: 'Playback speed: 1.5x' })).toBeVisible()
      await dialog.getByRole('button', { name: /^Sleep timer/ }).tap()
      const sleepMenu = dialog.getByRole('menu', { name: 'Sleep timer' })
      await expect(sleepMenu).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(sleepMenu).toBeHidden()
      await expect(dialog).toBeVisible()
      await dialog.getByRole('button', { name: /^Sleep timer/ }).tap()
      await sleepMenu.getByRole('menuitemradio', { name: '15 minutes' }).tap()
      await expect(dialog.getByRole('button', { name: /^Sleep timer: \d+:\d+ left/ })).toBeVisible()

      // The chevron, Escape and Back close it; Back leaves no extra history entry behind.
      await dialog.getByRole('button', { name: 'Close player' }).tap()
      await expect(dialog).toBeHidden()
      await expect(openPlayer(page)).toHaveAttribute('aria-expanded', 'false')
      await expect.poll(() => page.evaluate(() => history.state?.playerSheet ?? false)).toBe(false)
      await openPlayer(page).tap()
      await expect(dialog).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      await openPlayer(page).tap()
      await expect(dialog).toBeVisible()
      await page.goBack()
      await expect(dialog).toBeHidden()
      await expect(page.getByRole('heading', { name: 'Songs', level: 1 })).toBeVisible()

      // The queue opens over the whole screen, from the full-screen player.
      await openPlayer(page).tap()
      await dialog.getByRole('button', { name: 'Queue' }).tap()
      await expect(dialog).toBeHidden()
      const queue = page.getByRole('complementary', { name: 'Queue' })
      await expect(queue).toBeVisible()
      expect(Math.round((await queue.boundingBox())!.width)).toBe(PHONE.width)
      await queue.getByRole('button', { name: 'Close queue' }).tap()
      await expect(queue).toBeHidden()
    })

    test('menus opened from the full-screen player stay on the screen', async ({ page }) => {
      await showAllPlayerButtons(page)
      await page.reload()
      await tabBar(page).getByRole('button', { name: 'Songs' }).tap()
      await slowDown(page)
      await songList(page).getByRole('listitem').filter({ hasText: 'Dusk' }).tap()
      await openPlayer(page).tap()
      const dialog = sheet(page)
      await expect.poll(async () => Math.round((await dialog.boundingBox())!.y)).toBe(0)

      for (const name of ['Playback speed', 'Sleep timer']) {
        await dialog.getByRole('button', { name: new RegExp(`^${name}`) }).tap()
        const menu = dialog.getByRole('menu', { name })
        await expect(menu).toBeVisible()
        const box = (await menu.boundingBox())!
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(PHONE.width)
        expect(box.y + box.height).toBeLessThanOrEqual(PHONE.height)
        await page.keyboard.press('Escape')
        await expect(menu).toBeHidden()
      }
    })

    test('buttons and rows are at least 44 × 44px', async ({ page }) => {
      await tabBar(page).getByRole('button', { name: 'Songs' }).tap()
      await expect(songList(page).getByRole('listitem')).toHaveCount(9)
      expect(await smallTargets(page.locator('body'))).toEqual([])
      for (const row of await songList(page).getByRole('listitem').all()) {
        expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }

      await tabBar(page).getByRole('button', { name: 'More' }).tap()
      expect(await smallTargets(page.getByRole('menu', { name: 'More pages' }))).toEqual([])
      await page.getByRole('menuitem', { name: 'Settings' }).tap()
      await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
      expect(await smallTargets(page.locator('body'))).toEqual([])

      await tabBar(page).getByRole('button', { name: 'Albums' }).tap()
      await page.getByRole('button', { name: 'First Light', exact: true }).first().tap()
      await expect(page.getByRole('heading', { name: 'First Light', level: 1 })).toBeVisible()
      expect(await smallTargets(page.locator('body'))).toEqual([])

      // Compact lists and the largest text (REQ-UI-006) keep the targets and fit the width.
      await tabBar(page).getByRole('button', { name: 'More' }).tap()
      await page.getByRole('menuitem', { name: 'Settings' }).tap()
      await page.getByRole('radiogroup', { name: 'Density' }).getByText('Compact', { exact: true }).tap()
      await page.getByRole('radiogroup', { name: 'Text size' }).getByText('Larger', { exact: true }).tap()
      await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
      await tabBar(page).getByRole('button', { name: 'Songs' }).tap()
      await expect(songList(page).getByRole('listitem')).toHaveCount(9)
      expect(await smallTargets(page.locator('body'))).toEqual([])
      for (const row of await songList(page).getByRole('listitem').all()) {
        expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
      const sunrise = songList(page).getByRole('listitem').filter({ hasText: 'Sunrise' })
      await expect(sunrise.locator('.col-duration')).toHaveText('0:01')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width)
    })

    test('wider windows keep the desktop layout', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 })
      await expect(tabBar(page)).toHaveCount(0)
      await expect(nav(page)).toBeVisible()
      await expect(page.locator('nav.nav')).toBeVisible()
      await expect(player(page).getByRole('slider', { name: 'Volume' })).toBeVisible()
      await expect(player(page).getByRole('button', { name: 'Next' })).toBeVisible()
      await expect(openPlayer(page)).toHaveCount(0)
      await nav(page).getByRole('button', { name: 'Songs' }).click()
      await expect(page.getByRole('button', { name: 'Sort by album' })).toBeVisible()

      // Back to phone size: the tab bar returns.
      await page.setViewportSize(PHONE)
      await expect(tabBar(page)).toBeVisible()
      await expect(page.locator('nav.nav')).toBeHidden()
    })
  })
})
