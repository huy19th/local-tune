import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown } from './helpers/setup'

/** REQ-UI-008: the skin is `data-skin` on <html>; Glass and Cover draw a backdrop layer behind the app. */

const skinOption = (page: Page) => page.getByRole('radiogroup', { name: 'Skin' })
const appliedSkin = (page: Page) => page.evaluate(() => document.documentElement.dataset.skin)
const bodyColor = (page: Page, token: string) =>
  page.evaluate((token) => getComputedStyle(document.body).getPropertyValue(token).trim(), token)
const backdrop = (page: Page) => page.locator('.skin-backdrop')

async function openSettings(page: Page) {
  await nav(page).getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(skinOption(page)).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-UI-008: app skin', () => {
  test('applies each skin at once and remembers it after a reload', async ({ page }) => {
    await openSettings(page)
    await expect(skinOption(page).getByRole('radio', { name: 'Plain' })).toBeChecked()
    await expect(skinOption(page).getByRole('radio')).toHaveCount(4)
    expect(await appliedSkin(page)).toBe('plain')
    const plain = { bg: await bodyColor(page, '--bg'), surface: await bodyColor(page, '--surface') }
    const navBox = await nav(page).boundingBox()
    const playerBox = await player(page).boundingBox()

    // Nothing is playing, so Cover shows as Tinted.
    for (const [label, skin, shown] of [
      ['Tinted', 'tinted', 'tinted'],
      ['Glass', 'glass', 'glass'],
      ['Cover', 'cover', 'tinted'],
    ] as const) {
      await skinOption(page).getByText(label, { exact: true }).click()
      await expect(skinOption(page).getByRole('radio', { name: label })).toBeChecked()
      await expect.poll(() => appliedSkin(page)).toBe(shown)
      expect(await page.evaluate(() => localStorage.getItem('local-tune:skin'))).toBe(skin)
      // Colors change; the layout doesn't.
      expect(await bodyColor(page, '--surface')).not.toBe(plain.surface)
      expect(await nav(page).boundingBox()).toEqual(navBox)
      expect(await player(page).boundingBox()).toEqual(playerBox)
      await expect(backdrop(page)).toHaveCount(shown === 'glass' ? 1 : 0)

      await page.reload()
      await expect.poll(() => appliedSkin(page)).toBe(shown)
      await openSettings(page)
      await expect(skinOption(page).getByRole('radio', { name: label })).toBeChecked()
    }

    await skinOption(page).getByText('Plain', { exact: true }).click()
    await expect.poll(() => appliedSkin(page)).toBe('plain')
    expect(await bodyColor(page, '--bg')).toBe(plain.bg)
    expect(await bodyColor(page, '--surface')).toBe(plain.surface)
    await expect(backdrop(page)).toHaveCount(0)
  })

  test('every skin follows the theme: Light, Dark and System', async ({ page }) => {
    /** Average of the body's rendered background channels, 0 (black) to 1 (white); alpha left out. */
    const bodyLightness = () =>
      page.evaluate(() => {
        const nums = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g)!.map(Number)
        const rgb = getComputedStyle(document.body).backgroundColor.startsWith('color(') ? nums.slice(0, 3) : nums.slice(0, 3).map((n) => n / 255)
        return (rgb[0]! + rgb[1]! + rgb[2]!) / 3
      })
    for (const [theme, scheme, dark] of [
      ['light', 'dark', false],
      ['dark', 'light', true],
      ['system', 'dark', true],
      ['system', 'light', false],
    ] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      for (const skin of ['plain', 'tinted', 'glass', 'cover']) {
        await page.evaluate(([t, s]) => {
          localStorage.setItem('local-tune:theme', t)
          localStorage.setItem('local-tune:skin', s)
        }, [theme, skin])
        await page.reload()
        await expect.poll(() => appliedSkin(page)).toBe(skin === 'cover' ? 'tinted' : skin)
        const lightness = await bodyLightness()
        expect(lightness, `${skin} with theme ${theme}, system ${scheme}`).toBeGreaterThan(dark ? 0 : 0.9)
        expect(lightness, `${skin} with theme ${theme}, system ${scheme}`).toBeLessThan(dark ? 0.15 : 1.01)
      }
    }
  })

  test('Cover shows the playing song’s cover and falls back to Tinted without one', async ({ page }) => {
    await openSettings(page)
    await skinOption(page).getByText('Cover', { exact: true }).click()
    await expect.poll(() => appliedSkin(page)).toBe('tinted')

    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect.poll(() => appliedSkin(page)).toBe('cover')
    const layer = page.getByTestId('skin-cover')
    await expect(layer).toHaveCount(1)
    expect(await layer.evaluate((el) => getComputedStyle(el).backgroundImage)).toMatch(/^url\("blob:/)
    expect(await layer.evaluate((el) => getComputedStyle(el).filter)).toContain('blur')

    // Dusk has no cover art.
    await page.getByRole('button', { name: 'Play Dusk' }).click()
    await expect(nowPlaying(page)).toHaveText('Dusk')
    await expect.poll(() => appliedSkin(page)).toBe('tinted')
    await expect(backdrop(page)).toHaveCount(0)
  })

  test('Glass and Cover show as Plain with reduced transparency or forced colors', async ({ page }) => {
    await openSettings(page)
    await skinOption(page).getByText('Glass', { exact: true }).click()
    await expect.poll(() => appliedSkin(page)).toBe('glass')

    const cdp = await page.context().newCDPSession(page)
    const setTransparency = (value: string) =>
      cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value }] })
    await setTransparency('reduce')
    await expect.poll(() => appliedSkin(page)).toBe('plain')
    await expect(backdrop(page)).toHaveCount(0)
    await skinOption(page).getByText('Cover', { exact: true }).click()
    await expect.poll(() => appliedSkin(page)).toBe('plain')
    await skinOption(page).getByText('Tinted', { exact: true }).click()
    await expect.poll(() => appliedSkin(page)).toBe('tinted')
    await setTransparency('')

    await skinOption(page).getByText('Glass', { exact: true }).click()
    await expect.poll(() => appliedSkin(page)).toBe('glass')
    await page.emulateMedia({ forcedColors: 'active' })
    await expect.poll(() => appliedSkin(page)).toBe('plain')
    await page.emulateMedia({ forcedColors: 'none' })
    await expect.poll(() => appliedSkin(page)).toBe('glass')
  })
})
