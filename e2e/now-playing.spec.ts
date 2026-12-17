import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown, songList } from './helpers/setup'

/** REQ-UI-018: the Now playing panel. */

const panel = (page: Page) => page.getByRole('complementary', { name: 'Now playing' })
const button = (page: Page) => player(page).getByRole('button', { name: 'Now playing', exact: true })
const queuePanel = (page: Page) => page.getByRole('complementary', { name: 'Queue' })
const lyricsPanel = (page: Page) => page.getByRole('complementary', { name: 'Lyrics' })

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

async function play(page: Page, title: string) {
  await nav(page).getByRole('button', { name: 'Songs' }).click()
  await slowDown(page)
  await songList(page).getByRole('button', { name: `Play ${title}` }).click()
  await expect(nowPlaying(page)).toHaveText(title)
}

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-UI-018: Now playing panel', () => {
  test('says when nothing plays; shows the cover, song, links and favorite of the song that plays, and follows it', async ({ page }) => {
    await button(page).click()
    await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(panel(page)).toContainText('Nothing playing')

    await play(page, 'Noon')
    await expect(panel(page).getByRole('heading', { name: 'Noon', level: 3 })).toBeVisible()
    await expect(panel(page).getByRole('button', { name: 'The Test Tones', exact: true })).toBeVisible()
    await expect(panel(page).getByRole('button', { name: 'First Light', exact: true })).toBeVisible()
    await expect(panel(page).getByRole('button', { name: 'Favorite Noon' })).toBeVisible()
    // The cover is as wide as the panel's content.
    const cover = (await panel(page).locator('.now-playing-cover .cover').boundingBox())!
    expect(cover.width).toBeGreaterThan(280)
    expect(Math.abs(cover.width - cover.height)).toBeLessThan(2)
    await expect(panel(page).getByRole('button', { name: /Next in queue/ })).toBeVisible()

    await player(page).getByRole('button', { name: 'Next', exact: true }).click()
    await expect(nowPlaying(page)).not.toHaveText('Noon')
    const title = await nowPlaying(page).textContent()
    await expect(panel(page).getByRole('heading', { level: 3 })).toHaveText(title!)

    await panel(page).getByRole('button', { name: 'First Light', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'First Light', level: 1 })).toBeVisible()
  })

  test('takes turns with the queue and lyrics panels, and is remembered', async ({ page }) => {
    await play(page, 'Noon')
    await button(page).click()
    await expect(panel(page)).toBeVisible()
    await panel(page).getByRole('button', { name: /Next in queue/ }).click()
    await expect(queuePanel(page)).toBeVisible()
    await expect(panel(page)).toBeHidden()

    // The cover in the player bar opens it too.
    await player(page).getByRole('button', { name: 'Show now playing' }).click()
    await expect(panel(page)).toBeVisible()
    await expect(queuePanel(page)).toBeHidden()

    await player(page).getByRole('button', { name: 'Lyrics', exact: true }).click()
    await expect(panel(page)).toBeHidden()
    await button(page).click()
    await expect(lyricsPanel(page)).toBeHidden()

    await page.reload()
    await expect(panel(page)).toBeVisible()
    await panel(page).getByRole('button', { name: 'Close now playing' }).click()
    await expect(panel(page)).toBeHidden()
    await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  })

  test('a lyrics card with the first lines opens the lyrics; none for a song without lyrics', async ({ page }) => {
    await writeOpfsText(page, 'The Test Tones/First Light/03 - NOON.lrc', 'First plain line\nSecond plain line\n')
    await play(page, 'Noon')
    await button(page).click()
    const card = panel(page).getByRole('button', { name: /^Lyrics/ })
    await expect(card).toContainText('First plain line')
    await expect(card).toContainText('Second plain line')
    await card.click()
    await expect(lyricsPanel(page)).toBeVisible()
    await expect(panel(page)).toBeHidden()

    await button(page).click()
    await player(page).getByRole('button', { name: 'Next', exact: true }).click()
    await expect(nowPlaying(page)).not.toHaveText('Noon')
    await expect(panel(page).getByRole('heading', { level: 3 })).not.toHaveText('Noon')
    await expect(panel(page).getByRole('button', { name: /^Lyrics/ })).toHaveCount(0)
  })

  test('is not offered on phones', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('.tab-bar')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Now playing', exact: true })).toHaveCount(0)
    await expect(panel(page)).toHaveCount(0)
  })
})
