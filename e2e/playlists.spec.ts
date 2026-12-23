import { expect, test, type Page } from '@playwright/test'
import { setPermission } from './helpers/fs-stubs'
import { addFixtureLibrary, insertIntoPlaylist, nav, nowPlaying, player, slowDown, songList, storedPlaylists } from './helpers/setup'

const playlistList = (page: Page) => page.getByRole('list', { name: 'Playlists', exact: true })
/** Names on the Playlists page, in order. */
const playlistNames = (page: Page) => playlistList(page).locator('.card-title')

/** Opens a playlist from the Playlists page (the navigation doesn't list playlists). */
async function openPlaylist(page: Page, name: string) {
  await nav(page).getByRole('button', { name: 'Playlists', exact: true }).click()
  await playlistList(page).getByRole('button').filter({ has: page.getByText(name, { exact: true }) }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}
const playlistSongs = (page: Page) => page.getByRole('list', { name: 'Playlist songs' })
const toast = (page: Page) => page.locator('.toast')
const menu = (page: Page) => page.getByRole('menu', { name: 'Add to playlist' })
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })

/** Creates a playlist from the Playlists page; ends on the new playlist's page. */
async function createPlaylist(page: Page, name: string) {
  await nav(page).getByRole('button', { name: 'Playlists', exact: true }).click()
  await page.getByRole('button', { name: 'New playlist' }).click()
  await dialog(page, 'New playlist').getByLabel('Name').fill(name)
  await dialog(page, 'New playlist').getByRole('button', { name: 'Create' }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
}

/** Opens the playlist menu of a song in the Songs view, from its "More options" menu. */
async function openSongPlaylistMenu(page: Page, title: string) {
  await songList(page).getByRole('button', { name: `More options for ${title}` }).click()
  await page.getByRole('menu', { name: `Options for ${title}` }).getByRole('menuitem', { name: 'Add to playlist' }).click()
}

/** Adds one song from the Songs view through its row menu. */
async function addSong(page: Page, title: string, playlist: string) {
  await openSongPlaylistMenu(page, title)
  await menu(page).getByRole('menuitem', { name: playlist }).click()
}

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-PL-001: create, rename and delete playlists', () => {
  test('creates, renames and deletes a playlist, listed on the Playlists page and kept after a reload', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Playlists', exact: true }).click()
    await expect(page.getByText('No playlists yet.')).toBeVisible()

    // An empty name is refused.
    await page.getByRole('button', { name: 'New playlist' }).click()
    await dialog(page, 'New playlist').getByRole('button', { name: 'Create' }).click()
    await expect(dialog(page, 'New playlist').getByRole('alert')).toHaveText('Enter a name.')
    await dialog(page, 'New playlist').getByRole('button', { name: 'Cancel' }).click()

    await createPlaylist(page, 'Road trip')
    await createPlaylist(page, 'Chill')
    // Playlists are listed on the Playlists page only, not in the navigation.
    await expect(nav(page).getByRole('button', { name: 'Chill' })).toHaveCount(0)
    await expect(nav(page).getByRole('button', { name: 'Playlists', exact: true })).toHaveAttribute('aria-current', 'page')
    // The playlist page shows its card's picture beside its name, and "Back" returns to the list.
    await expect(page.locator('.detail-header > .cover')).toBeVisible()
    await nav(page).getByRole('button', { name: 'Playlists', exact: true }).click()
    await expect(playlistNames(page)).toHaveText(['Chill', 'Road trip'])
    await openPlaylist(page, 'Chill')
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(playlistNames(page)).toHaveText(['Chill', 'Road trip'])
    await openPlaylist(page, 'Chill')

    // A name already used is refused, ignoring case.
    await page.getByRole('button', { name: 'Rename' }).click()
    await dialog(page, 'Rename playlist').getByLabel('Name').fill('road TRIP')
    await dialog(page, 'Rename playlist').getByRole('button', { name: 'Rename' }).click()
    await expect(dialog(page, 'Rename playlist').getByRole('alert')).toHaveText('There is already a playlist called “road TRIP”.')
    await dialog(page, 'Rename playlist').getByLabel('Name').fill('Evening')
    await dialog(page, 'Rename playlist').getByRole('button', { name: 'Rename' }).click()
    await expect(page.getByRole('heading', { name: 'Evening', level: 1 })).toBeVisible()

    await expect.poll(async () => (await storedPlaylists(page)).map((p) => p.name)).toEqual(['Evening', 'Road trip'])
    await page.reload()
    await nav(page).getByRole('button', { name: 'Playlists', exact: true }).click()
    await expect(playlistNames(page)).toHaveText(['Evening', 'Road trip'])

    // Deleting asks first; cancelling keeps the playlist.
    await openPlaylist(page, 'Road trip')
    await page.getByRole('button', { name: 'Delete' }).click()
    await dialog(page, 'Delete playlist?').getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByRole('heading', { name: 'Road trip', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'Delete' }).click()
    await expect(dialog(page, 'Delete playlist?')).toContainText('The songs stay in your library')
    await dialog(page, 'Delete playlist?').getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByRole('heading', { name: 'Playlists', level: 1 })).toBeVisible()
    await expect(playlistNames(page)).toHaveText(['Evening'])

    // The songs are still there.
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await expect(songList(page).getByRole('listitem')).toHaveCount(9)
  })
})

test.describe('REQ-PL-002: add, remove and reorder songs', () => {
  test('adds a song, an album and a selection, saying when songs are already in the playlist', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()

    // "New playlist…" from a song's menu creates the playlist with that song.
    await openSongPlaylistMenu(page, 'Morning')
    await menu(page).getByRole('menuitem', { name: 'New playlist…' }).click()
    await dialog(page, 'New playlist').getByLabel('Name').fill('Road trip')
    await dialog(page, 'New playlist').getByRole('button', { name: 'Create' }).click()
    await expect(toast(page)).toHaveText(/Added “Morning” to “Road trip”\./)

    await addSong(page, 'Morning', 'Road trip')
    await expect(toast(page)).toHaveText(/“Morning” is already in “Road trip”\./)

    // A selection of several songs, after turning on selection; shift-click selects a range.
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await songList(page).getByRole('checkbox', { name: 'Select Mùa thu Hà Nội' }).click()
    await songList(page).getByRole('checkbox', { name: 'Select 夜の歌' }).click()
    const bar = page.getByRole('toolbar', { name: 'Selected songs' })
    await expect(bar).toContainText('2 selected')
    await bar.getByRole('button', { name: 'Add to playlist' }).click()
    await menu(page).getByRole('menuitem', { name: 'Road trip' }).click()
    await expect(toast(page)).toHaveText(/Added 2 songs to “Road trip”\./)
    await bar.getByRole('button', { name: 'Clear selection' }).click()

    // A whole album: only the songs not already in it are added.
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: 'First Light', exact: true }).click()
    await page.getByRole('button', { name: 'Add album to playlist' }).click()
    await menu(page).getByRole('menuitem', { name: 'Road trip' }).click()
    await expect(toast(page)).toHaveText(/Added 3 songs to “Road trip” \(1 already in it\)\./)

    await openPlaylist(page, 'Road trip')
    await expect(playlistSongs(page).getByRole('listitem')).toHaveText([
      /Morning/,
      /Mùa thu Hà Nội|夜の歌/,
      /Mùa thu Hà Nội|夜の歌/,
      /Sunrise/,
      /Noon/,
      /Dusk/,
    ])
  })

  test('selects a range with shift-click', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await page.getByRole('button', { name: 'Sort by title' }).click()
    // By title: Dusk, Morning, Mùa thu Hà Nội, … Checkboxes show only in selection mode.
    await expect(songList(page).getByRole('checkbox')).toHaveCount(0)
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await songList(page).getByRole('checkbox', { name: 'Select Dusk' }).click()
    await songList(page).getByRole('checkbox', { name: 'Select Mùa thu Hà Nội' }).click({ modifiers: ['Shift'] })
    await expect(page.getByRole('toolbar', { name: 'Selected songs' })).toContainText('3 selected')
    // "Done" leaves selection mode and clears the selection.
    await page.getByRole('button', { name: 'Done' }).click()
    await expect(songList(page).getByRole('checkbox')).toHaveCount(0)
    await expect(page.getByRole('toolbar', { name: 'Selected songs' })).toHaveCount(0)
  })

  test('removes and reorders songs, keeping the order after a reload', async ({ page }) => {
    await createPlaylist(page, 'Mix')
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    for (const title of ['Sunrise', 'Morning', 'Noon', 'Dusk']) await addSong(page, title, 'Mix')
    await openPlaylist(page, 'Mix')
    const rows = playlistSongs(page).getByRole('listitem')
    await expect(rows).toHaveText([/Sunrise/, /Morning/, /Noon/, /Dusk/])

    await playlistSongs(page).getByRole('button', { name: 'Remove Morning from playlist' }).click()
    await expect(rows).toHaveText([/Sunrise/, /Noon/, /Dusk/])

    // Sorted, the songs can't be dragged; a third click on the header restores the playlist's order.
    const byTitle = page.getByRole('button', { name: 'Sort by title' })
    await byTitle.click()
    await expect(rows).toHaveText([/Dusk/, /Noon/, /Sunrise/])
    await expect(playlistSongs(page).getByRole('button', { name: /^Reorder / })).toHaveCount(0)
    await byTitle.click()
    await byTitle.click()
    await expect(rows).toHaveText([/Sunrise/, /Noon/, /Dusk/])

    // Keys don't move songs: dragging is mouse or touch only.
    const handle = playlistSongs(page).getByRole('button', { name: 'Reorder Sunrise' })
    await handle.focus()
    for (const key of ['Space', 'ArrowDown', 'ArrowDown', 'Space']) {
      await page.keyboard.press(key)
      await page.waitForTimeout(100)
    }
    await expect(rows).toHaveText([/Sunrise/, /Noon/, /Dusk/])
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())

    const dragTo = async (y: (row: { y: number; height: number }) => number, over: string) => {
      const from = (await handle.boundingBox())!
      const to = (await rows.filter({ hasText: over }).boundingBox())!
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
      await page.mouse.down()
      await page.mouse.move(from.x + from.width / 2, y(to), { steps: 10 })
      await page.mouse.up()
    }
    // Sunrise to the end, then back above Noon.
    await dragTo((row) => row.y + row.height - 4, 'Dusk')
    await expect(rows).toHaveText([/Noon/, /Dusk/, /Sunrise/])
    await page.waitForTimeout(100) // dnd-kit swallows clicks for 50 ms after a drop
    await dragTo((row) => row.y + 4, 'Noon')
    await expect(rows).toHaveText([/Sunrise/, /Noon/, /Dusk/])
    // The handle keeps mouse focus after the drop, but the row's buttons hide once the pointer leaves it.
    await page.mouse.move(0, 0)
    await expect(playlistSongs(page).getByRole('button', { name: 'Remove Sunrise from playlist' })).toHaveCSS('opacity', '0')

    await expect.poll(async () => (await storedPlaylists(page))[0]!.files).toEqual(['01 - Sunrise.mp3', '03 - Noon.flac', '04 - Dusk.wav'])
    await page.reload()
    await openPlaylist(page, 'Mix')
    await expect(rows).toHaveText([/Sunrise/, /Noon/, /Dusk/])
  })
})

test.describe('REQ-PL-003: play a playlist', () => {
  test('shows count and total time, plays in order and skips songs not in the library', async ({ page }) => {
    await createPlaylist(page, 'Mix')
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    for (const title of ['Noon', 'Sunrise', 'Mùa thu Hà Nội']) await addSong(page, title, 'Mix')
    await expect.poll(async () => (await storedPlaylists(page))[0]!.files).toHaveLength(3)
    await insertIntoPlaylist(page, 'Mix', 1, 'gone-source:Old/Lost Song.mp3')
    await page.reload()
    await openPlaylist(page, 'Mix')

    await expect(page.getByTestId('playlist-summary')).toHaveText(/^4 songs · 0:0[34]$/)
    const rows = playlistSongs(page).getByRole('listitem')
    await expect(rows).toHaveText([/Noon/, /Lost Song.*Not in your library/, /Sunrise/, /Mùa thu Hà Nội/])
    await expect(playlistSongs(page).getByRole('button', { name: 'Play Lost Song' })).toBeDisabled()

    await slowDown(page)
    await page.locator('.detail-header').getByRole('button', { name: 'Play playlist' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(page.getByRole('complementary', { name: 'Queue' }).getByRole('listitem')).toHaveText([
      /Noon/,
      /Sunrise/,
      /Mùa thu Hà Nội/,
    ])
    await expect(playlistSongs(page).locator('[aria-current="true"]')).toContainText('Noon')
  })

  test('marks songs from a folder without access, and skips them', async ({ page }) => {
    await createPlaylist(page, 'Mix')
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    for (const title of ['Noon', 'Sunrise']) await addSong(page, title, 'Mix')
    await expect.poll(async () => (await storedPlaylists(page))[0]!.files).toHaveLength(2)
    await setPermission(page, 'My Music', 'prompt')
    await page.reload()
    await openPlaylist(page, 'Mix')
    await expect(playlistSongs(page).getByRole('listitem')).toHaveText([/Noon.*needs access/, /Sunrise.*needs access/])
  })
})
