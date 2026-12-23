import { expect, test, type Locator, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown, songList } from './helpers/setup'

const albumGrid = (page: Page) => page.getByRole('list', { name: 'Albums' })
const card = (page: Page, name: string) => albumGrid(page).getByRole('listitem').filter({ hasText: name })
const playButton = (page: Page, name: string) => albumGrid(page).getByRole('button', { name: `Play ${name}` })
const pauseButton = (page: Page, name: string) => albumGrid(page).getByRole('button', { name: `Pause ${name}` })
const hoverBackground = (cardItem: Locator) =>
  cardItem.locator('.card').evaluate((el) => getComputedStyle(el, '::before').backgroundColor)
const TRANSPARENT = 'rgba(0, 0, 0, 0)'

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
  await slowDown(page)
})

test.describe('REQ-LIB-012: album card with year, artist link and Play', () => {
  test.beforeEach(async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Albums' }).click()
  })

  test('shows "year • artist"; the artist opens the artist page, not the album', async ({ page }) => {
    await expect(card(page, 'First Light').locator('.card-subtitle')).toHaveText('2021 • The Test Tones')
    await expect(card(page, '夜').locator('.card-subtitle')).toHaveText('Nguyễn Văn Ánh')
    await card(page, 'First Light').getByRole('button', { name: 'The Test Tones', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'The Test Tones', level: 1 })).toBeVisible()
  })

  test('Play shows on hover, plays the album, and stays as Pause while it plays', async ({ page }) => {
    const play = playButton(page, 'First Light')
    await expect(play).toHaveCSS('opacity', '0')
    await card(page, 'First Light').hover()
    await expect(play).toHaveCSS('opacity', '1')
    // At the bottom right of the cover.
    const [cover, button] = await Promise.all([
      card(page, 'First Light').locator('.cover').boundingBox(),
      play.boundingBox(),
    ])
    expect(button!.x + button!.width).toBeGreaterThan(cover!.x + cover!.width - 16)
    expect(button!.y + button!.height).toBeGreaterThan(cover!.y + cover!.height - 16)

    await play.click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(player(page).getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Albums', level: 1 })).toBeVisible() // didn't open the album
    await page.mouse.move(0, 0)
    await expect(pauseButton(page, 'First Light')).toHaveCSS('opacity', '1')

    // Pause, then Play resumes the same song.
    await pauseButton(page, 'First Light').click()
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    await expect(playButton(page, 'First Light')).toBeVisible()
    await playButton(page, 'First Light').click()
    await expect(pauseButton(page, 'First Light')).toBeVisible()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
  })

  test('the card is highlighted on hover, and its title has its full name as a tooltip', async ({ page }) => {
    const firstLight = card(page, 'First Light')
    expect(await hoverBackground(firstLight)).toBe(TRANSPARENT)
    await firstLight.hover()
    expect(await hoverBackground(firstLight)).not.toBe(TRANSPARENT)

    // The title's tooltip is its full name, cut off or not.
    await expect(firstLight.locator('.card-title')).toHaveAttribute('title', 'First Light')
  })
})

test.describe('REQ-PLAY-017: remember where the queue was started', () => {
  test('an album played from elsewhere is not "playing"; started from its page it is', async ({ page }) => {
    // From the Songs page: the album keeps its Play button.
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await songList(page).getByRole('listitem').filter({ hasText: /^Sunrise/ }).dblclick()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await expect(playButton(page, 'First Light')).toHaveCount(1)
    await expect(pauseButton(page, 'First Light')).toHaveCount(0)
    await albumGrid(page).getByRole('button', { name: 'First Light', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Play album' })).toBeVisible()

    // A song row on the album page starts the album.
    await page.getByRole('list', { name: 'Album songs' }).getByRole('listitem').filter({ hasText: 'Noon' }).dblclick()
    await expect(nowPlaying(page)).toHaveText('Noon')
    await expect(page.locator('.detail-actions').getByRole('button', { name: 'Pause' })).toBeVisible()
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await expect(pauseButton(page, 'First Light')).toBeVisible()
  })
})

test.describe('REQ-LIB-011: several artists in one tag', () => {
  test('a song tagged "A; B" is under each artist, with a link to each', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await songList(page).getByRole('button', { name: 'More options for Sunrise' }).click()
    await page.getByRole('menuitem', { name: 'Edit tags' }).click()
    const editor = page.getByRole('dialog', { name: 'Edit tags' })
    await editor.getByLabel('Artist', { exact: true }).fill('The Test Tones; Guest Star')
    await editor.getByRole('button', { name: 'Save' }).click()
    await expect(editor).toHaveCount(0)

    const row = songList(page).getByRole('listitem').filter({ hasText: /^Sunrise/ })
    await expect(row.locator('.song-artist')).toHaveText('The Test Tones, Guest Star')
    await expect(row.locator('.song-artist').getByRole('button')).toHaveText(['The Test Tones', 'Guest Star'])

    await nav(page).getByRole('button', { name: 'Artists' }).click()
    const artists = page.getByRole('list', { name: 'Artists' }).getByRole('listitem')
    await expect(artists.filter({ hasText: 'Guest Star' })).toHaveText(/Guest Star\s*1 album · 1 song/)
    await expect(artists.filter({ hasText: 'The Test Tones' })).toHaveText(/The Test Tones\s*2 albums · 5 songs/)
    await expect(artists.filter({ hasText: ';' })).toHaveCount(0)

    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await row.getByRole('button', { name: 'Guest Star' }).click()
    await expect(page.getByRole('heading', { name: 'Guest Star', level: 1 })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Artist songs' }).getByRole('listitem')).toHaveText([/Sunrise/])
  })
})
