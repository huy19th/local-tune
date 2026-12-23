import { expect, test, type Page } from '@playwright/test'
import { accentVariants } from '../src/features/accent/color'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown } from './helpers/setup'

/**
 * REQ-UI-007: the accent color follows the current song's cover. The fixture cover is a plain #3b5bdb square on
 * Sunrise, Morning and Noon; Dusk has none.
 */

const COVER = accentVariants('#3b5bdb')
const accentSwitch = (page: Page) => page.getByRole('switch', { name: 'Accent from cover art' })
const queue = (page: Page) => page.getByRole('complementary', { name: 'Queue' })
/** The accent set on <html> by the option; empty when the theme's own accent is used. */
const inlineAccent = (page: Page) => page.evaluate(() => document.documentElement.style.getPropertyValue('--accent'))
const inlineOnAccent = (page: Page) => page.evaluate(() => document.documentElement.style.getPropertyValue('--on-accent'))
const accentOf = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => getComputedStyle(el).getPropertyValue('--accent').trim())

async function openSettings(page: Page) {
  await nav(page).getByRole('button', { name: 'Settings', exact: true }).click()
}

async function playFirstLight(page: Page) {
  await nav(page).getByRole('button', { name: 'Albums' }).click()
  await page.getByRole('button', { name: 'First Light', exact: true }).click()
  await page.getByRole('button', { name: 'Play album' }).click()
  await expect(nowPlaying(page)).toHaveText('Sunrise')
}

test.describe('REQ-UI-007: accent color from the cover art', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await addFixtureLibrary(page)
    await slowDown(page)
  })

  test('is off by default: the theme’s accent stays while a song with a cover plays', async ({ page }) => {
    await openSettings(page)
    await expect(accentSwitch(page)).toHaveAttribute('aria-checked', 'false')
    await playFirstLight(page)
    await page.waitForTimeout(500)
    expect(await inlineAccent(page)).toBe('')
  })

  test('takes the cover’s color, adjusted to the theme; back to normal without a cover or when turned off; remembered', async ({ page }) => {
    await openSettings(page)
    await accentSwitch(page).click()
    await expect(accentSwitch(page)).toHaveAttribute('aria-checked', 'true')
    expect(await inlineAccent(page)).toBe('') // no song yet

    await playFirstLight(page)
    await expect.poll(() => near(inlineAccent(page), COVER.dark.accent)).toBe(true)
    expect(await inlineOnAccent(page)).toBe(COVER.dark.onAccent)
    // Lightened for the dark page: not the cover's own dark blue, nor the theme's default accent.
    expect(COVER.dark.accent).not.toBe('#3b5bdb')
    expect(COVER.dark.accent).not.toBe('#95a8f3')

    // The system theme changes: the light variant (the cover's blue already passes on white).
    await page.emulateMedia({ colorScheme: 'light' })
    await expect.poll(() => near(inlineAccent(page), COVER.light.accent)).toBe(true)
    expect(await inlineOnAccent(page)).toBe('#ffffff')
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect.poll(() => near(inlineAccent(page), COVER.dark.accent)).toBe(true)

    // A song without cover art: the theme's accent.
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await queue(page).getByRole('button', { name: /^Dusk/ }).click()
    await expect(nowPlaying(page)).toHaveText('Dusk')
    await expect.poll(() => inlineAccent(page)).toBe('')
    expect(await inlineOnAccent(page)).toBe('')

    await queue(page).getByRole('button', { name: /^Noon/ }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
    await expect.poll(() => near(inlineAccent(page), COVER.dark.accent)).toBe(true)

    // Remembered after a reload, and applied to the restored song.
    await page.reload()
    await expect(nowPlaying(page)).toHaveText('Noon')
    await expect.poll(() => near(inlineAccent(page), COVER.dark.accent)).toBe(true)
    await openSettings(page)
    await expect(accentSwitch(page)).toHaveAttribute('aria-checked', 'true')

    // Turned off: the theme's accent at once.
    await accentSwitch(page).click()
    await expect(accentSwitch(page)).toHaveAttribute('aria-checked', 'false')
    expect(await inlineAccent(page)).toBe('')
    await page.reload()
    await expect(nowPlaying(page)).toHaveText('Noon')
    await page.waitForTimeout(500)
    expect(await inlineAccent(page)).toBe('')
  })

  test('the accent reaches the controls, with a short transition unless reduced motion is asked for', async ({ page }) => {
    await openSettings(page)
    await accentSwitch(page).click()
    await playFirstLight(page)
    await expect.poll(() => near(inlineAccent(page), COVER.dark.accent)).toBe(true)
    const accent = await inlineAccent(page)
    await openSettings(page)
    // The switch that is on uses the accent, with the on-accent thumb.
    await expect.poll(() => accentSwitch(page).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(hexToRgb(accent))
    const thumb = await accentSwitch(page).locator('.switch-thumb').evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(thumb).toBe(hexToRgb(COVER.dark.onAccent))
    expect(await accentOf(page, 'button')).toBe(hexToRgb(accent))

    const duration = () => page.evaluate(() => getComputedStyle(document.documentElement).transitionDuration)
    expect(await duration()).toBe('0.4s')
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
    expect(await duration()).toBe('0s')
  })
})

/** Whether two hex colors match give or take a few steps per channel: decoding the cover can shift it slightly. */
async function near(actual: Promise<string>, expected: string, tolerance = 4) {
  const a = await actual
  if (!/^#[0-9a-f]{6}$/.test(a)) return false
  return [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(expected.slice(i, i + 2), 16)) <= tolerance)
}

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}
