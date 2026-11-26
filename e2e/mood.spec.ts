import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown } from './helpers/setup'
import { recordWebAudio } from './helpers/webAudio'

/** REQ-UI-013: the Mood visualizer, a strip along the bottom of the window that never blocks the controls. */

const strip = (page: Page) => page.getByTestId('mood-visualizer')
const option = (page: Page) => page.getByRole('radiogroup', { name: 'Visualizer' })

const drawnPixels = (page: Page) =>
  strip(page).evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    let n = 0
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) n++
    return n
  })

async function chooseMood(page: Page) {
  await nav(page).getByRole('button', { name: 'Settings', exact: true }).click()
  await option(page).getByText('Mood', { exact: true }).click()
  await expect(option(page).getByRole('radio', { name: 'Mood' })).toBeChecked()
  await expect(option(page)).toContainText('follow the mood and intensity of the song')
}

async function playSunrise(page: Page) {
  await nav(page).getByRole('button', { name: 'Songs' }).click()
  await slowDown(page)
  await page.getByRole('button', { name: 'Play Sunrise' }).click()
  await expect(nowPlaying(page)).toHaveText('Sunrise')
}

/** Clicks the middle of an element with the mouse, as a user would: whatever is on top gets the click. */
async function clickThrough(page: Page, name: string) {
  const box = (await player(page).getByRole('button', { name, exact: true }).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

test.beforeEach(async ({ page }) => {
  await recordWebAudio(page)
  await addFixtureLibrary(page)
})

test.describe('REQ-UI-013: mood visualizer', () => {
  test('draws a full-width strip 3 × the player bar’s height over it, and hides the small visualizer', async ({ page }) => {
    await chooseMood(page)
    await playSunrise(page)
    await expect(strip(page)).toHaveAttribute('data-state', 'drawing')
    await expect(page.getByTestId('visualizer')).toHaveCount(0)
    await expect(strip(page)).toHaveAttribute('aria-hidden', 'true')

    const [box, bar, viewport] = await Promise.all([
      strip(page).boundingBox(),
      player(page).boundingBox(),
      page.viewportSize(),
    ])
    expect(box!.width).toBe(viewport!.width)
    expect(box!.y + box!.height).toBe(viewport!.height)
    expect(box!.height).toBeCloseTo(bar!.height * 3, 0)
    expect(await strip(page).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none')
    await expect.poll(() => drawnPixels(page)).toBeGreaterThan(0)
    await expect(strip(page)).toHaveAttribute('data-mood', /calm|dreamy|energetic|intense/)
  })

  test('never blocks the player bar: clicks under the strip reach the buttons', async ({ page }) => {
    await chooseMood(page)
    await playSunrise(page)
    await expect(strip(page)).toHaveAttribute('data-state', 'drawing')
    // The element at the Pause button's center is the button, not the canvas.
    const box = (await player(page).getByRole('button', { name: 'Pause' }).boundingBox())!
    const topmost = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label'), [
      box.x + box.width / 2,
      box.y + box.height / 2,
    ] as const)
    expect(topmost).toBe('Pause')

    await clickThrough(page, 'Pause')
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    // Paused: the strip stops and clears.
    await expect(strip(page)).toHaveAttribute('data-state', 'idle')
    expect(await drawnPixels(page)).toBe(0)

    await clickThrough(page, 'Play')
    await expect(strip(page)).toHaveAttribute('data-state', 'drawing')
  })

  test('on phones it covers the compact player, which still takes taps', async ({ page }) => {
    await chooseMood(page)
    await page.setViewportSize({ width: 390, height: 800 })
    await page.locator('.tab-bar').getByRole('button', { name: 'Songs' }).click()
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(strip(page)).toHaveAttribute('data-state', 'drawing')
    await clickThrough(page, 'Pause')
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  })

  test('is off when the user prefers reduced motion', async ({ page }) => {
    await chooseMood(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await playSunrise(page)
    await expect(strip(page)).toHaveCount(0)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(strip(page)).toBeVisible()
  })
})
