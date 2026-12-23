import { expect, test, type Page } from '@playwright/test'
import { contrastRatio, HEADER_TEXT, headerTint, parseHex } from '../src/features/accent/color'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown } from './helpers/setup'

/**
 * REQ-UI-019: album and playlist headers, tinted with their cover's color. The fixture cover is a plain #3b5bdb
 * square on First Light; "Tuyển tập" has no cover.
 */

const header = (page: Page) => page.locator('.cover-header')
const tintOf = (page: Page) => header(page).getAttribute('data-tint')
const afterOpacity = (page: Page) => header(page).evaluate((el) => getComputedStyle(el, '::after').opacity)

/** Whether two hex colors match give or take a few steps per channel: decoding the cover can shift it slightly. */
function near(actual: string | null, expected: string, tolerance = 6) {
  if (!actual) return false
  const [a, b] = [parseHex(actual), parseHex(expected)]
  return Math.abs(a.r - b.r) <= tolerance && Math.abs(a.g - b.g) <= tolerance && Math.abs(a.b - b.b) <= tolerance
}

async function openAlbum(page: Page, name: string) {
  await nav(page).getByRole('button', { name: 'Albums' }).click()
  await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name, exact: true }).click()
}

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-UI-019: header for album and playlist pages', () => {
  for (const theme of ['dark', 'light'] as const) {
    test(`tints the header with the cover's color, readable in the ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme })
      await openAlbum(page, 'First Light')
      await expect.poll(() => tintOf(page)).not.toBeNull()
      const tint = (await tintOf(page))!
      expect(near(tint, headerTint('#3b5bdb', theme))).toBe(true)
      for (const text of HEADER_TEXT[theme]) expect(contrastRatio(text, tint)).toBeGreaterThanOrEqual(4.5)
      await expect.poll(() => afterOpacity(page)).toBe('1')
      // The page's text colors are the ones the tint was made for.
      const color = await page.locator('#album-heading').evaluate((el) => getComputedStyle(el).color)
      const [r, g, b] = color.match(/\d+/g)!.map(Number)
      expect(contrastRatio({ r: r!, g: g!, b: b! }, tint)).toBeGreaterThanOrEqual(4.5)
    })
  }

  test('a cover without color, or no cover, gives a neutral header; the Cover skin has no tint', async ({ page }) => {
    await openAlbum(page, 'Tuyển tập')
    await expect(page.getByRole('heading', { name: 'Tuyển tập', level: 1 })).toBeVisible()
    await page.waitForTimeout(300)
    expect(await tintOf(page)).toBeNull()
    expect(await afterOpacity(page)).toBe('0')

    await page.evaluate(() => (document.documentElement.dataset.skin = 'cover'))
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: 'First Light', exact: true }).click()
    await expect.poll(() => tintOf(page)).not.toBeNull()
    expect(await header(page).evaluate((el) => getComputedStyle(el, '::after').display)).toBe('none')
  })

  test('a large round Play / Pause in the accent, and Shuffle play', async ({ page }) => {
    await openAlbum(page, 'First Light')
    await slowDown(page)
    const play = header(page).getByRole('button', { name: 'Play album', exact: true })
    const box = (await play.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(52)
    const [bg, accent] = await play.evaluate((el) => [
      getComputedStyle(el).backgroundColor,
      getComputedStyle(el).getPropertyValue('--accent').trim(),
    ])
    const hex = accent.startsWith('#') ? parseHex(accent) : null
    if (hex) expect(bg).toBe(`rgb(${hex.r}, ${hex.g}, ${hex.b})`)

    const shuffle = player(page).getByRole('button', { name: 'Shuffle' })
    await expect(shuffle).toHaveAttribute('aria-pressed', 'false')
    await header(page).getByRole('button', { name: 'Shuffle album' }).click()
    await expect(shuffle).toHaveAttribute('aria-pressed', 'true')
    await expect(nowPlaying(page)).toHaveText(/Sunrise|Morning|Noon|Dusk/)
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(page.getByRole('complementary', { name: 'Queue' }).getByRole('listitem')).toHaveCount(4)
    await expect(header(page).getByRole('button', { name: 'Pause' })).toBeVisible()
  })

  test('the playlist page has the same header, Play / Pause and Shuffle play', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Playlists' }).click()
    await page.getByRole('button', { name: /New playlist/ }).first().click()
    await page.getByRole('dialog').getByLabel('Name').fill('Mix')
    await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click()
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    for (const title of ['Noon', 'Dusk']) {
      await page.getByRole('button', { name: `More options for ${title}` }).click()
      await page.getByRole('menuitem', { name: 'Add to playlist' }).click()
      await page.getByRole('menuitem', { name: 'Mix' }).click()
    }
    await nav(page).getByRole('button', { name: 'Playlists' }).click()
    await page.getByRole('button', { name: /^Mix/ }).first().click()
    await expect(page.getByRole('heading', { name: 'Mix', level: 1 })).toBeVisible()
    await expect.poll(() => tintOf(page)).not.toBeNull()

    await slowDown(page)
    await header(page).getByRole('button', { name: 'Play playlist', exact: true }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
    await header(page).getByRole('button', { name: 'Pause' }).click()
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    await header(page).getByRole('button', { name: 'Shuffle playlist' }).click()
    await expect(player(page).getByRole('button', { name: 'Shuffle' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('once the Play button scrolls under the top bar, a slim bar with Play / Pause and the name shows', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 420 })
    await openAlbum(page, 'First Light')
    await expect.poll(() => tintOf(page)).not.toBeNull()
    const bar = page.getByTestId('page-bar')
    const main = page.locator('main')
    await expect(bar).toBeHidden()
    const contentTop = await page.locator('.cover-header').evaluate((el) => el.getBoundingClientRect().top)

    await main.evaluate((el) => el.scrollTo(0, el.scrollHeight))
    await expect(bar).toBeVisible()
    await expect(bar).toContainText('First Light')
    // In the header's tint, and showing it moved nothing on the page.
    expect(await bar.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
      await header(page).evaluate((el) => {
        const probe = document.createElement('span')
        probe.style.color = getComputedStyle(el).getPropertyValue('--header-tint')
        document.body.append(probe)
        const color = getComputedStyle(probe).color
        probe.remove()
        return color
      }),
    )
    const topBarBox = (await page.locator('.top-bar').boundingBox())!
    await expect.poll(async () => Math.round((await bar.boundingBox())!.y)).toBe(Math.round(topBarBox.y + topBarBox.height))

    await slowDown(page)
    await bar.getByRole('button', { name: 'Play album' }).click()
    await expect(nowPlaying(page)).not.toBeEmpty()
    await bar.getByRole('button', { name: 'Pause' }).click()
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()

    await main.evaluate((el) => el.scrollTo(0, 0))
    await expect(bar).toBeHidden()
    expect(await page.locator('.cover-header').evaluate((el) => el.getBoundingClientRect().top)).toBe(contentTop)
  })
})
