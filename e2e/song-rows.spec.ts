import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown, songList } from './helpers/setup'

const row = (page: Page, title: string) => songList(page).getByRole('listitem').filter({ hasText: new RegExp(`^${title}`) })
const playerPlay = (page: Page) => player(page).getByRole('button', { name: 'Play', exact: true })
const playerPause = (page: Page) => player(page).getByRole('button', { name: 'Pause', exact: true })

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
  await nav(page).getByRole('button', { name: 'Songs' }).click()
  await slowDown(page)
})

test.describe('REQ-LIB-013: Play button on a song’s cover', () => {
  test('shows over the cover on hover; the column left of it stays empty', async ({ page }) => {
    await expect(page.locator('.song-header .col-lead')).toHaveText('')
    const sunrise = row(page, 'Sunrise')
    const play = sunrise.getByRole('button', { name: 'Play Sunrise' })
    await expect(play).toHaveCSS('opacity', '0')
    await sunrise.hover()
    await expect(play).toHaveCSS('opacity', '1')
    const [cover, button] = await Promise.all([sunrise.locator('.cover').boundingBox(), play.boundingBox()])
    expect(button).toEqual(cover)

    await play.click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await page.mouse.move(0, 0)
    // The playing song keeps the equalizer over its cover; Pause on hover.
    await expect(sunrise.locator('.song-cover .equalizer')).toBeVisible()
    await sunrise.hover()
    await sunrise.getByRole('button', { name: 'Pause Sunrise' }).click()
    await expect(playerPlay(page)).toBeVisible()
  })

  test('selecting shows checkboxes in that column without moving the rows; album pages show track numbers', async ({ page }) => {
    const cover = row(page, 'Sunrise').locator('.cover')
    const before = (await cover.boundingBox())!
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    const checkbox = row(page, 'Sunrise').getByRole('checkbox')
    await expect(checkbox).toBeVisible()
    expect((await cover.boundingBox())!.x).toBe(before.x)
    expect((await checkbox.boundingBox())!.x + 16).toBeLessThan(before.x)
    await page.getByRole('button', { name: 'Done' }).click()

    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: 'First Light', exact: true }).click()
    const tracks = page.getByRole('list', { name: 'Album songs' }).locator('.track-number')
    await expect(tracks).toHaveText(['1', '2', '3', '4'])
  })
})

test.describe('REQ-LIB-014: one click plays a song', () => {
  test('a click plays; on the playing song it pauses and resumes; a double-click plays once', async ({ page }) => {
    await row(page, 'Sunrise').locator('.song-title').click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(playerPause(page)).toBeVisible()
    await player(page).getByRole('button', { name: 'Queue', exact: true }).click()
    await expect(page.getByRole('complementary', { name: 'Queue' }).getByRole('listitem')).toHaveCount(9)
    await player(page).getByRole('button', { name: 'Queue', exact: true }).click()

    await row(page, 'Sunrise').locator('.col-duration').click()
    await expect(playerPlay(page)).toBeVisible()
    await row(page, 'Sunrise').locator('.col-duration').click()
    await expect(playerPause(page)).toBeVisible()
    await expect(nowPlaying(page)).toHaveText('Sunrise')

    await row(page, 'Dusk').locator('.song-title').dblclick()
    await expect(nowPlaying(page)).toHaveText('Dusk')
    await expect(playerPause(page)).toBeVisible()
  })

  test('links and buttons in a row do only their own action; Ctrl+click selects', async ({ page }) => {
    await row(page, 'Noon').getByRole('button', { name: 'Favorite Noon' }).click()
    await expect(nowPlaying(page)).toHaveCount(0)
    await row(page, 'Noon').click({ modifiers: ['ControlOrMeta'] })
    await expect(row(page, 'Noon').getByRole('checkbox')).toBeChecked()
    await expect(nowPlaying(page)).toHaveCount(0)
    // While selecting, a click selects.
    await row(page, 'Dusk').locator('.song-title').click()
    await expect(row(page, 'Dusk').getByRole('checkbox')).toBeChecked()
    await expect(nowPlaying(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Done' }).click()

    await row(page, 'Noon').getByRole('button', { name: 'The Test Tones' }).click()
    await expect(page.getByRole('heading', { name: 'The Test Tones', level: 1 })).toBeVisible()
    await expect(nowPlaying(page)).toHaveCount(0)
  })
})
