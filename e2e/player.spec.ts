import { expect, test, type Page } from '@playwright/test'
import { installFsStubs, pickFolder, setPermission } from './helpers/fs-stubs'
import { copyFolderToOpfs, FIXTURE_LIBRARY } from './helpers/opfs'
import { readTable, showAllPlayerButtons } from './helpers/setup'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const songList = (page: Page) => page.getByRole('list', { name: 'Songs' })
const nowPlaying = (page: Page) => page.getByTestId('now-playing-title')
const player = (page: Page) => page.getByRole('contentinfo', { name: 'Player' })

/** Fixture songs are ~1 s long; slow playback 10× so a song stays current while the test acts. */
async function slowDown(page: Page) {
  await page.evaluate(() => {
    const audio = document.querySelector('audio')!
    audio.defaultPlaybackRate = 0.1
    audio.playbackRate = 0.1
    audio.addEventListener('loadstart', () => (audio.playbackRate = 0.1))
  })
}

/** A stored setting. Poll it before a reload: the UI updates first and the write lands right after. */
const savedSetting = async (page: Page, key: string) =>
  (await readTable<{ key: string; value: unknown }>(page, 'settings')).find((s) => s.key === key)?.value

const audioState = (page: Page) =>
  page.evaluate(() => {
    const audio = document.querySelector('audio')!
    return { paused: audio.paused, src: audio.src, volume: audio.volume }
  })

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
  await showAllPlayerButtons(page) // REQ-UI-025: these tests use Speed and Sleep timer
  await page.goto('/')
  await copyFolderToOpfs(page, FIXTURE_LIBRARY, 'My Music')
  await pickFolder(page, 'My Music')
  await page.getByRole('button', { name: 'Choose music folder' }).click()
  await expect(page.getByRole('list', { name: 'Music sources' })).toContainText('9 songs', { timeout: 20_000 })
  await nav(page).getByRole('button', { name: 'Songs' }).click()
})

test.describe('REQ-LIB-004: Songs view', () => {
  test('lists every song with title, artist, album and duration', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Songs' })).toBeVisible()
    await expect(songList(page).getByRole('listitem')).toHaveCount(9)
    const sunrise = songList(page).getByRole('listitem').filter({ hasText: 'Sunrise' })
    await expect(sunrise.locator('.song-artist')).toHaveText('The Test Tones')
    await expect(sunrise).toContainText('First Light')
    await expect(sunrise).toContainText('0:01')
    await expect(songList(page)).toContainText('Mùa thu Hà Nội')
    await expect(songList(page)).toContainText('夜の歌')
  })

  test('sorts by a column, and reverses on a second click', async ({ page }) => {
    const rows = songList(page).getByRole('listitem')
    // Default: by title, A→Z.
    await expect(rows.first()).toContainText('Dusk')
    await expect(rows.nth(1)).toContainText('Morning')
    await page.getByRole('button', { name: 'Sort by title' }).click()
    await expect(rows.first()).toContainText('夜の歌')

    // Other columns: ties sorted by title, A→Z even when reversed.
    await page.getByRole('button', { name: 'Sort by album' }).click()
    const firstLight = rows.filter({ hasText: 'First Light' }).locator('.song-title')
    await expect(firstLight).toHaveText(['Dusk', 'Morning', 'Noon', 'Sunrise'])
    await page.getByRole('button', { name: 'Sort by album' }).click()
    await expect(firstLight).toHaveText(['Dusk', 'Morning', 'Noon', 'Sunrise'])

    // The duration column's header is a clock icon with a "Duration" tooltip.
    await expect(page.getByRole('button', { name: 'Sort by duration' })).toHaveAttribute('title', 'Duration')
  })

  test("a song's artist and album open their pages", async ({ page }) => {
    const sunrise = songList(page).getByRole('listitem').filter({ hasText: 'Sunrise' })
    await sunrise.getByRole('button', { name: 'The Test Tones' }).click()
    await expect(page.getByRole('heading', { name: 'The Test Tones', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'Back', exact: true }).click()

    await sunrise.getByRole('button', { name: 'First Light' }).click()
    await expect(page.getByRole('heading', { name: 'First Light', level: 1 })).toBeVisible()
    await expect(nav(page).getByRole('button', { name: 'Albums' })).toHaveAttribute('aria-current', 'page')
  })
})

test.describe('REQ-PLAY-001: play a song', () => {
  test('plays the chosen song and highlights it', async ({ page }) => {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(player(page)).toContainText('The Test Tones')
    await expect(songList(page).locator('[aria-current="true"]')).toContainText('Sunrise')
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)
    expect((await audioState(page)).src).toMatch(/^blob:/)

    await player(page).getByRole('button', { name: 'Pause' }).click()
    await expect.poll(async () => (await audioState(page)).paused).toBe(true)
    await player(page).getByRole('button', { name: 'Play', exact: true }).click()
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)
  })

  test("a row's play button shows on hover, pauses the playing song and resumes it", async ({ page }) => {
    await slowDown(page)
    const sunrise = songList(page).getByRole('listitem').filter({ hasText: 'Sunrise' })
    const playButton = sunrise.getByRole('button', { name: 'Play Sunrise' })
    await page.mouse.move(0, 0)
    await expect(playButton).toHaveCSS('opacity', '0')
    await sunrise.hover()
    await expect(playButton).toHaveCSS('opacity', '1')

    await playButton.click()
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)
    const pauseButton = sunrise.getByRole('button', { name: 'Pause Sunrise' })
    await expect(pauseButton.locator('svg')).toBeVisible() // a pause icon on hover…
    await page.mouse.move(0, 0)
    await expect(pauseButton.locator('.equalizer')).toBeVisible() // …an equalizer otherwise
    await expect(pauseButton.locator('svg')).toBeHidden()

    await sunrise.hover()
    await pauseButton.click()
    await expect.poll(async () => (await audioState(page)).paused).toBe(true)
    await page.mouse.move(0, 0)
    await expect(playButton).toHaveCSS('opacity', '0') // hidden again once paused

    // Resumes rather than reloading the song (which would give it a new object URL).
    const { src } = await audioState(page)
    await sunrise.hover()
    await playButton.click()
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)
    expect((await audioState(page)).src).toBe(src)
  })

  test('plays all four formats', async ({ page }) => {
    await slowDown(page)
    for (const title of ['Sunrise', 'Morning', 'Noon', 'Dusk']) {
      await page.getByRole('button', { name: `Play ${title}` }).click()
      await expect(nowPlaying(page)).toHaveText(title)
      await expect.poll(async () => (await audioState(page)).paused, { message: title }).toBe(false)
    }
    await expect(player(page).getByRole('alert')).toHaveCount(0)
  })

  test('remembers the volume after a reload', async ({ page }) => {
    await player(page).getByRole('slider', { name: 'Volume' }).fill('0.3')
    await expect.poll(async () => (await audioState(page)).volume).toBeCloseTo(0.3)
    await page.reload()
    await expect(player(page).getByRole('slider', { name: 'Volume' })).toHaveValue('0.3')
    await expect.poll(async () => (await audioState(page)).volume).toBeCloseTo(0.3)
  })

  test('shows an error and moves on when a file was deleted', async ({ page }) => {
    await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory()
      const album = await (await (await root.getDirectoryHandle('My Music')).getDirectoryHandle('The Test Tones')).getDirectoryHandle('First Light')
      await album.removeEntry('01 - Sunrise.mp3')
    })
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(player(page).getByRole('alert')).toHaveText(/Couldn't play “Sunrise”: the file was moved or deleted\./)
    await expect(nowPlaying(page)).toHaveText('Upper Case Extension')
  })
})

test.describe('REQ-PLAY-002: play queue', () => {
  test('plays on through the list and stops after the last song', async ({ page }) => {
    const rows = songList(page).getByRole('listitem')
    const lastTwo = [await rows.nth(7).locator('.song-title').innerText(), await rows.nth(8).locator('.song-title').innerText()]
    await rows.nth(7).getByRole('button', { name: /^Play / }).click() // by position: two songs share a title
    await expect(nowPlaying(page)).toHaveText(lastTwo[1]!, { timeout: 5_000 })
    // After the last song: stopped, still showing it, ready to play again.
    // (The button also reads "Play" — disabled — while a song loads, so wait for it to be enabled.)
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeEnabled({ timeout: 5_000 })
    await expect.poll(async () => (await audioState(page)).paused).toBe(true)
    await expect(nowPlaying(page)).toHaveText(lastTwo[1]!)
    await expect(player(page).getByTestId('elapsed')).toHaveText('0:00')
  })

  test('"Next" and "Previous" move through the queue', async ({ page }) => {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Noon' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
    await player(page).getByRole('button', { name: 'Next' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    // Once Sunrise plays: while it loads, the audio element still holds the previous song's file.
    await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
    // Well into the song: one click still goes back a song.
    await page.evaluate(() => (document.querySelector('audio')!.currentTime = 0.8))
    await player(page).getByRole('button', { name: 'Previous' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
  })

  test('shows the queue, and plays a song picked from it', async ({ page }) => {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await player(page).getByRole('button', { name: 'Queue' }).click()
    const queue = page.getByRole('complementary', { name: 'Queue' })
    await expect(queue.getByRole('listitem')).toHaveCount(9)
    await expect(queue.locator('[aria-current="true"]')).toContainText('Sunrise')
    await queue.getByRole('button', { name: /^Dusk/ }).click()
    await expect(nowPlaying(page)).toHaveText('Dusk')
  })
})

test.describe('REQ-PLAY-007, REQ-PLAY-008: reorder and remove songs in the queue', () => {
  const queue = (page: Page) => page.getByRole('complementary', { name: 'Queue' })
  const queueTitles = (page: Page) => queue(page).locator('.queue-title')

  test.beforeEach(async ({ page }) => {
    await slowDown(page)
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await page.getByRole('button', { name: 'First Light', exact: true }).click()
    await page.getByRole('button', { name: 'Play album' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(queueTitles(page)).toHaveText(['Sunrise', 'Morning', 'Noon', 'Dusk'])
  })

  test('shows each song with its cover', async ({ page }) => {
    const entries = queue(page).getByRole('listitem')
    await expect(entries.nth(0).locator('.cover img')).toHaveCount(1)
    await expect(entries.nth(3).locator('.cover img')).toHaveCount(0) // Dusk has no cover
    await expect(entries.nth(3).locator('.cover svg')).toHaveCount(1)
  })

  test('drags songs to a new place without interrupting the current one', async ({ page }) => {
    // Keys don't move songs: dragging is mouse or touch only.
    await queue(page).getByRole('button', { name: 'Reorder Dusk' }).focus()
    for (const key of ['Space', 'ArrowUp', 'ArrowUp', 'Space']) {
      await page.keyboard.press(key)
      await page.waitForTimeout(100)
    }
    await expect(queueTitles(page)).toHaveText(['Sunrise', 'Morning', 'Noon', 'Dusk'])

    const dragAbove = async (title: string, above: string) => {
      const from = (await queue(page).getByRole('button', { name: `Reorder ${title}` }).boundingBox())!
      const to = (await queue(page).getByRole('listitem').filter({ hasText: above }).boundingBox())!
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
      await page.mouse.down()
      await page.mouse.move(from.x + from.width / 2, to.y + 4, { steps: 10 })
      await page.mouse.up()
    }
    await dragAbove('Dusk', 'Morning')
    await expect(queueTitles(page)).toHaveText(['Sunrise', 'Dusk', 'Morning', 'Noon'])
    await page.waitForTimeout(100) // dnd-kit swallows clicks for 50 ms after a drop
    await dragAbove('Noon', 'Dusk')
    await expect(queueTitles(page)).toHaveText(['Sunrise', 'Noon', 'Dusk', 'Morning'])
    const handle = queue(page).getByRole('button', { name: 'Reorder Noon' })
    // The handle keeps mouse focus after the drop, but its buttons hide once the pointer leaves the row.
    await page.mouse.move(0, 0)
    await expect(handle).toHaveCSS('opacity', '0')
    await expect(queue(page).getByRole('button', { name: 'Remove Noon from queue' })).toHaveCSS('opacity', '0')
    await page.waitForTimeout(100) // dnd-kit swallows clicks for 50 ms after a drop

    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(queue(page).locator('[aria-current="true"]')).toContainText('Sunrise')
    await player(page).getByRole('button', { name: 'Next' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
  })

  test('removes songs; removing the current one plays the next', async ({ page }) => {
    await queue(page).getByRole('button', { name: 'Remove Noon from queue' }).click()
    await expect(queueTitles(page)).toHaveText(['Sunrise', 'Morning', 'Dusk'])
    await expect(nowPlaying(page)).toHaveText('Sunrise')

    await queue(page).getByRole('button', { name: 'Remove Sunrise from queue' }).click()
    await expect(queueTitles(page)).toHaveText(['Morning', 'Dusk'])
    await expect(nowPlaying(page)).toHaveText('Morning')
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)

    await queue(page).getByRole('button', { name: 'Remove Morning from queue' }).click()
    await queue(page).getByRole('button', { name: 'Remove Dusk from queue' }).click()
    await expect(queue(page)).toBeHidden()
    await expect(player(page).getByRole('button', { name: 'Queue' })).toBeDisabled()
    await expect(player(page)).toContainText('Nothing playing')
  })
})

test.describe('REQ-PLAY-005, REQ-PLAY-006: queue a song from its "More options" menu', () => {
  const songMenuItem = async (page: Page, title: string, item: string) => {
    await songList(page).getByRole('button', { name: `More options for ${title}` }).click()
    await page.getByRole('menu', { name: `Options for ${title}` }).getByRole('menuitem', { name: item }).click()
  }

  test('from the keyboard: focus stays on the button, Tab and Escape close the menu', async ({ page }) => {
    const button = songList(page).getByRole('button', { name: 'More options for Dusk' })
    await button.click()
    const menu = page.getByRole('menu', { name: 'Options for Dusk' })
    await expect(menu).toBeVisible()
    await expect(button).toBeFocused()

    await page.keyboard.press('ArrowDown')
    await expect(button).toBeFocused()
    await expect(page.locator('.toast')).toHaveCount(0)

    // Tab moves on to the element after the button.
    await page.keyboard.press('Tab')
    await expect(menu).toHaveCount(0)
    const movedOn = await button.evaluate(
      (el) => (el.compareDocumentPosition(document.activeElement!) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    )
    expect(movedOn).toBe(true)

    await button.click()
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await expect(button).toBeFocused()
  })

  test('"Play next" puts the song after the current one, "Add to queue" at the end', async ({ page }) => {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Noon' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')

    await songMenuItem(page, 'Dusk', 'Play next')
    await expect(page.locator('.toast')).toHaveText(/“Dusk” will play next./)
    await songMenuItem(page, 'Morning', 'Add to queue')
    await expect(page.locator('.toast').last()).toHaveText(/Added “Morning” to the queue./)

    await player(page).getByRole('button', { name: 'Queue' }).click()
    const queueTitles = page.getByRole('complementary', { name: 'Queue' }).locator('.queue-title')
    await expect(queueTitles).toHaveCount(11)
    const titles = await queueTitles.allInnerTexts()
    expect(titles[titles.indexOf('Noon') + 1]).toBe('Dusk')
    expect(titles.at(-1)).toBe('Morning')
    await expect(nowPlaying(page)).toHaveText('Noon') // not interrupted

    await player(page).getByRole('button', { name: 'Next' }).click()
    await expect(nowPlaying(page)).toHaveText('Dusk')
  })
})

test.describe('REQ-PLAY-003: shuffle', () => {
  test('plays the chosen song first, and turning it off restores the list order', async ({ page }) => {
    await slowDown(page)
    const shuffle = player(page).getByRole('button', { name: 'Shuffle' })
    await expect(shuffle).toHaveAttribute('aria-pressed', 'false')
    await shuffle.click()
    await expect(shuffle).toHaveAttribute('aria-pressed', 'true')

    await page.getByRole('button', { name: 'Play Noon' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    const queueTitles = page.getByRole('complementary', { name: 'Queue' }).locator('.queue-title')
    await expect(queueTitles).toHaveCount(9)
    await expect(queueTitles.first()).toHaveText('Noon')

    await shuffle.click()
    const listTitles = await songList(page).locator('.song-title').allInnerTexts()
    await expect(queueTitles).toHaveText(listTitles)
    await expect(nowPlaying(page)).toHaveText('Noon')
  })

  test('is remembered after a reload', async ({ page }) => {
    const shuffle = player(page).getByRole('button', { name: 'Shuffle' })
    await shuffle.click()
    await expect.poll(() => savedSetting(page, 'shuffle')).toBe(true)
    await page.reload()
    await expect(player(page).getByRole('button', { name: 'Shuffle' })).toHaveAttribute('aria-pressed', 'true')
  })
})

test.describe('REQ-PLAY-004: loop', () => {
  test('one button cycles off → list → one song → off, and is remembered after a reload', async ({ page }) => {
    await player(page).getByRole('button', { name: 'Loop: off' }).click()
    await player(page).getByRole('button', { name: 'Loop: list' }).click()
    await expect(player(page).getByRole('button', { name: 'Loop: one song' })).toBeVisible()
    await expect.poll(() => savedSetting(page, 'loop')).toBe('one')
    await page.reload()
    await player(page).getByRole('button', { name: 'Loop: one song' }).click()
    await expect(player(page).getByRole('button', { name: 'Loop: off' })).toBeVisible()
  })

  test('loop list: starts the queue again after the last song', async ({ page }) => {
    await player(page).getByRole('button', { name: 'Loop: off' }).click()
    const rows = songList(page).getByRole('listitem')
    const first = await rows.nth(0).locator('.song-title').innerText()
    await rows.nth(8).getByRole('button', { name: /^Play / }).click()
    await expect(nowPlaying(page)).toHaveText(first, { timeout: 5_000 })
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)
  })

  test('loop one song: plays the same song again when it ends', async ({ page }) => {
    await player(page).getByRole('button', { name: 'Loop: off' }).click()
    await player(page).getByRole('button', { name: 'Loop: list' }).click()
    await page.evaluate(() => {
      const audio = document.querySelector('audio')!
      ;(window as unknown as { endedCount: number }).endedCount = 0
      audio.addEventListener('ended', () => (window as unknown as { endedCount: number }).endedCount++)
    })
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { endedCount: number }).endedCount), { timeout: 5_000 })
      .toBeGreaterThanOrEqual(2)
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)
  })
})

test.describe('REQ-SRC-003: songs from a folder without access', () => {
  test('are marked unavailable, and playing one restores access first', async ({ page }) => {
    await setPermission(page, 'My Music', 'prompt')
    await page.reload()
    await expect(songList(page).getByRole('listitem').first()).toContainText('(needs access)')

    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click() // the stub grants access when asked
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(songList(page)).not.toContainText('(needs access)')
    await expect(page.getByRole('region', { name: 'Folder access' })).toHaveCount(0)
  })
})

test.describe('REQ-PLAY-010: keyboard controls', () => {
  const pauseButton = (page: Page) => player(page).getByRole('button', { name: 'Pause' })
  const playButton = (page: Page) => player(page).getByRole('button', { name: 'Play', exact: true })
  const currentTime = (page: Page) => page.evaluate(() => document.querySelector('audio')!.currentTime)

  test.beforeEach(async ({ page }) => {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(pauseButton(page)).toBeVisible()
  })

  test('Space plays and pauses, without pressing the button that has focus', async ({ page }) => {
    await page.keyboard.press('Space')
    await expect(playButton(page)).toBeVisible()
    await page.keyboard.press('Space')
    await expect(pauseButton(page)).toBeVisible()

    await player(page).getByRole('button', { name: 'Shuffle' }).click()
    await expect(player(page).getByRole('button', { name: 'Shuffle' })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Space')
    await expect(playButton(page)).toBeVisible()
    await expect(player(page).getByRole('button', { name: 'Shuffle' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('ArrowLeft goes back to the start; ArrowRight goes to the end, and the next song plays', async ({ page }) => {
    await page.keyboard.press('Space')
    await player(page).getByRole('slider', { name: 'Seek' }).fill('0.5')
    await page.keyboard.press('ArrowLeft')
    await expect.poll(() => currentTime(page)).toBe(0)
    await expect(playButton(page)).toBeVisible() // stays paused
    await expect.poll(() => savedSetting(page, 'sessionTime')).toBe(0)

    // Paused, the song still ends and the next one plays, at the first press.
    await page.keyboard.press('ArrowRight')
    await expect(nowPlaying(page)).not.toHaveText('Sunrise')
    await expect(pauseButton(page)).toBeVisible()

    const second = await nowPlaying(page).innerText()
    await page.keyboard.press('ArrowRight')
    await expect(nowPlaying(page)).not.toHaveText(second)
  })

  test('take priority over a slider', async ({ page }) => {
    const volume = player(page).getByRole('slider', { name: 'Volume' })
    await volume.fill('0.5')
    await page.keyboard.press('Space')
    await expect(playButton(page)).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await expect(volume).toHaveValue('0.5')
    await expect.poll(() => currentTime(page)).toBe(0)
  })

  test('take priority over a checkbox', async ({ page }) => {
    await page.getByRole('button', { name: 'Select' }).click()
    const checkbox = songList(page).getByRole('checkbox').first()
    await checkbox.click()
    await expect(checkbox).toBeChecked()
    await page.keyboard.press('Space')
    await expect(playButton(page)).toBeVisible()
    await expect(checkbox).toBeChecked()
  })

  test('are left to a text field', async ({ page }) => {
    const search = page.getByRole('searchbox', { name: 'Search' })
    await search.click()
    await page.keyboard.type('a b')
    await expect(search).toHaveValue('a b')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.type('c')
    await expect(search).toHaveValue('a cb')
    await expect(pauseButton(page)).toBeVisible()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await search.fill('')

    await songList(page).getByRole('button', { name: 'More options for Noon' }).click()
    await page.getByRole('menuitem', { name: 'Edit tags' }).click()
    const title = page.getByRole('dialog', { name: 'Edit tags' }).getByLabel('Title', { exact: true })
    await title.fill('Noon')
    await title.press('Space')
    await expect(title).toHaveValue('Noon ')
    await expect(pauseButton(page)).toBeVisible()
  })

  test('work while a menu or a dialog is open', async ({ page }) => {
    await songList(page).getByRole('button', { name: 'More options for Noon' }).click()
    const menu = page.getByRole('menu', { name: 'Options for Noon' })
    await page.keyboard.press('Space')
    await expect(playButton(page)).toBeVisible()
    await expect(menu).toBeVisible()

    await menu.getByRole('menuitem', { name: 'Edit tags' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit tags' })
    await dialog.getByRole('button', { name: 'Cancel' }).focus()
    await page.keyboard.press('Space')
    await expect(pauseButton(page)).toBeVisible()
    await expect(dialog).toBeVisible()
  })

  test('do nothing with a modifier', async ({ page }) => {
    // Nothing focused: the browser's own Shift+Space would press a focused button.
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await page.keyboard.press('Shift+Space')
    await expect(pauseButton(page)).toBeVisible()
    await page.keyboard.press('Control+ArrowRight')
    await expect(nowPlaying(page)).toHaveText('Sunrise')
  })
})

test.describe('REQ-PLAY-011: keyboard control for the volume', () => {
  const volume = (page: Page) => player(page).getByRole('slider', { name: 'Volume' })
  const seekBar = (page: Page) => player(page).getByRole('slider', { name: 'Seek' })

  test('ArrowUp and ArrowDown move it by 5% with no song, stop at the limits, and it is remembered', async ({ page }) => {
    await expect(volume(page)).toHaveValue('0.8')
    await page.keyboard.press('ArrowUp')
    await expect(volume(page)).toHaveValue('0.85')
    expect((await audioState(page)).volume).toBeCloseTo(0.85)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(volume(page)).toHaveValue('0.75')

    await expect.poll(() => savedSetting(page, 'volume')).toBe(0.75)
    await page.reload()
    await expect(volume(page)).toHaveValue('0.75')

    await volume(page).fill('0.98')
    await page.keyboard.press('ArrowUp')
    await expect(volume(page)).toHaveValue('1')
    await volume(page).fill('0.02')
    await page.keyboard.press('ArrowDown')
    await expect(volume(page)).toHaveValue('0')
  })

  test('on the seek bar they change the volume, without seeking or interrupting the song', async ({ page }) => {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
    await page.keyboard.press('Space')
    await seekBar(page).fill('0.5')

    await page.keyboard.press('ArrowUp')
    await expect(volume(page)).toHaveValue('0.85')
    await expect(seekBar(page)).toHaveValue('0.5')
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
  })

  test('work while a menu is open', async ({ page }) => {
    await songList(page).getByRole('button', { name: 'More options for Noon' }).click()
    await page.keyboard.press('ArrowDown')
    await expect(volume(page)).toHaveValue('0.75')
    await expect(page.getByRole('menu', { name: 'Options for Noon' })).toBeVisible()
  })

  test('are left to a text field, and to the browser with a modifier', async ({ page }) => {
    await page.getByRole('searchbox', { name: 'Search' }).click()
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowDown')
    await expect(volume(page)).toHaveValue('0.8')

    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await page.keyboard.press('Shift+ArrowUp')
    await expect(volume(page)).toHaveValue('0.8')
  })
})

test.describe('REQ-PLAY-012: playback speed', () => {
  const speedButton = (page: Page) => player(page).getByRole('button', { name: /^Playback speed/ })
  const seekBar = (page: Page) => player(page).getByRole('slider', { name: 'Seek' })
  const rates = (page: Page) =>
    page.evaluate(() => {
      const audio = document.querySelector('audio')!
      return { rate: audio.playbackRate, preservesPitch: audio.preservesPitch, paused: audio.paused, src: audio.src, time: audio.currentTime }
    })
  async function chooseSpeed(page: Page, speed: string) {
    await speedButton(page).click()
    await page.getByRole('menu', { name: 'Playback speed' }).getByRole('menuitemradio', { name: speed, exact: true }).click()
  }

  test('the menu lists the speeds and marks the current one; the choice stands out and is remembered', async ({ page }) => {
    await expect(speedButton(page)).toHaveAttribute('title', 'Playback speed: 1x')
    await expect(speedButton(page).locator('svg')).toBeVisible()
    await expect(speedButton(page)).not.toHaveClass(/is-active/)

    await speedButton(page).click()
    const items = page.getByRole('menu', { name: 'Playback speed' }).getByRole('menuitemradio')
    await expect(items).toHaveText(['0.5x', '0.75x', '1x', '1.25x', '1.5x', '2x'])
    await expect(page.getByRole('menuitemradio', { name: '1x', exact: true })).toHaveAttribute('aria-checked', 'true')
    await expect(items.locator('svg')).toHaveCount(1)
    await expect(page.getByRole('menuitemradio', { name: '1x', exact: true }).locator('svg')).toBeVisible()

    await page.getByRole('menuitemradio', { name: '1.5x' }).click()
    await expect(page.getByRole('menu', { name: 'Playback speed' })).toBeHidden()
    await expect(speedButton(page)).toHaveAttribute('title', 'Playback speed: 1.5x')
    await expect(speedButton(page)).toHaveClass(/is-active/)
    expect((await rates(page)).rate).toBe(1.5)

    await expect.poll(() => savedSetting(page, 'playbackRate')).toBe(1.5)
    await page.reload()
    await expect(speedButton(page)).toHaveAttribute('title', 'Playback speed: 1.5x')
    await expect.poll(async () => (await rates(page)).rate).toBe(1.5)

    await chooseSpeed(page, '1x')
    await expect(speedButton(page)).not.toHaveClass(/is-active/)
    expect((await rates(page)).rate).toBe(1)
  })

  test('a playing song keeps playing from its position, with the same pitch', async ({ page }) => {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
    const before = await rates(page)

    await chooseSpeed(page, '0.5x')
    const after = await rates(page)
    expect(after).toMatchObject({ rate: 0.5, preservesPitch: true, paused: false, src: before.src })
    expect(after.time).toBeGreaterThanOrEqual(before.time)
    await expect(nowPlaying(page)).toHaveText('Sunrise')
  })

  test('a paused song stays paused at its position, and seeking still moves in song time', async ({ page }) => {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await player(page).getByRole('button', { name: 'Pause' }).click()
    await seekBar(page).fill('0.5')
    const duration = await page.getByTestId('duration').textContent()

    await chooseSpeed(page, '2x')
    expect(await rates(page)).toMatchObject({ rate: 2, paused: true })
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    await expect(seekBar(page)).toHaveValue('0.5')
    await expect(page.getByTestId('duration')).toHaveText(duration!)

    await page.keyboard.press('ArrowLeft')
    await expect(seekBar(page)).toHaveValue('0')
    expect((await rates(page)).rate).toBe(2)
  })

  test('a speed chosen with no song loaded stays for every song', async ({ page }) => {
    await chooseSpeed(page, '1.5x')
    await page.evaluate(() => {
      const audio = document.querySelector('audio')!
      const played = ((window as unknown as { played: [string, number][] }).played = [])
      audio.addEventListener('playing', () => void (played as [string, number][]).push([audio.src, audio.playbackRate]))
    })
    await page.getByRole('button', { name: 'Play Dusk' }).click()

    // Fixture songs are ~1 s long, so auto-advance soon moves on to the next one.
    await expect
      .poll(() => page.evaluate(() => new Set((window as unknown as { played: [string, number][] }).played.map(([src]) => src)).size), { timeout: 10_000 })
      .toBeGreaterThanOrEqual(2)
    const played = await page.evaluate(() => (window as unknown as { played: [string, number][] }).played)
    expect(played.every(([, rate]) => rate === 1.5)).toBe(true)
  })
})

test.describe('REQ-PLAY-013: sleep timer', () => {
  const sleepButton = (page: Page) => player(page).getByRole('button', { name: /^Sleep timer/ })
  const sleepMenu = (page: Page) => page.getByRole('menu', { name: 'Sleep timer' })
  async function chooseSleep(page: Page, option: string) {
    await sleepButton(page).click()
    await sleepMenu(page).getByRole('menuitemradio', { name: option, exact: true }).click()
  }

  test('the menu lists the times and marks the current one; it can be turned off, and a reload turns it off', async ({ page }) => {
    await expect(sleepButton(page)).toHaveAttribute('title', 'Sleep timer: off')
    await expect(sleepButton(page)).not.toHaveClass(/is-active/)

    await sleepButton(page).click()
    await expect(sleepMenu(page).getByRole('menuitemradio')).toHaveText(['15 minutes', '30 minutes', '45 minutes', '60 minutes', '90 minutes', 'After this song'])
    await expect(sleepMenu(page).locator('[aria-checked="true"]')).toHaveCount(0)
    await expect(sleepMenu(page).getByRole('menuitem', { name: 'Turn off timer' })).toHaveCount(0)
    await sleepMenu(page).getByRole('menuitemradio', { name: '15 minutes' }).click()

    await expect(sleepMenu(page)).toBeHidden()
    await expect(sleepButton(page)).toHaveAttribute('title', /^Sleep timer: 1[45]:\d\d left$/)
    await expect(sleepButton(page)).toHaveClass(/is-active/)

    await chooseSleep(page, 'After this song')
    await expect(sleepButton(page)).toHaveAttribute('title', 'Sleep timer: after this song')
    await sleepButton(page).click()
    await expect(sleepMenu(page).getByRole('menuitemradio', { name: 'After this song' })).toHaveAttribute('aria-checked', 'true')
    await expect(sleepMenu(page).locator('[aria-checked="true"] svg')).toBeVisible()
    await sleepMenu(page).getByRole('menuitem', { name: 'Turn off timer' }).click()
    await expect(sleepButton(page)).toHaveAttribute('title', 'Sleep timer: off')
    await expect(sleepButton(page)).not.toHaveClass(/is-active/)

    await chooseSleep(page, '30 minutes')
    await page.reload()
    await expect(sleepButton(page)).toHaveAttribute('title', 'Sleep timer: off')
  })

  test('when the time is up, the song pauses at its position and Play continues', async ({ page }) => {
    await page.clock.install()
    await page.reload()
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
    await chooseSleep(page, '15 minutes')

    await page.clock.fastForward('15:01')
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    expect((await audioState(page)).paused).toBe(true)
    await expect(page.getByText('Paused by the sleep timer')).toBeVisible()
    await expect(sleepButton(page)).toHaveAttribute('title', 'Sleep timer: off')
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    const position = await page.evaluate(() => document.querySelector('audio')!.currentTime)

    await player(page).getByRole('button', { name: 'Play', exact: true }).click()
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)
    expect(await page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThanOrEqual(position)
  })

  test('after this song, the next song is current, paused at 0:00, and Play starts it', async ({ page }) => {
    await chooseSleep(page, 'After this song')
    // Fixture songs are ~1 s long, so Dusk soon ends by itself.
    await page.getByRole('button', { name: 'Play Dusk' }).click()

    await expect(page.getByText('Paused by the sleep timer')).toBeVisible({ timeout: 10_000 })
    await expect(nowPlaying(page)).toHaveText('Morning')
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    expect((await audioState(page)).paused).toBe(true)
    await expect(page.getByTestId('elapsed')).toHaveText('0:00')
    await expect(sleepButton(page)).toHaveAttribute('title', 'Sleep timer: off')

    await slowDown(page)
    await player(page).getByRole('button', { name: 'Play', exact: true }).click()
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)
    await expect(nowPlaying(page)).toHaveText('Morning')
  })
})

test.describe('REQ-PLAY-009: resume the previous listening session', () => {
  const queue =(page: Page) => page.getByRole('complementary', { name: 'Queue' })
  const seekBar = (page: Page) => player(page).getByRole('slider', { name: 'Seek' })

  /** Plays Sunrise, leaves it paused at 0.5 s and waits for that to be saved. */
  async function leaveOffAtSunrise(page: Page) {
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await player(page).getByRole('button', { name: 'Pause' }).click()
    await seekBar(page).fill('0.5')
    await expect.poll(() => savedSetting(page, 'sessionTime')).toBe(0.5)
  }

  test('brings back the queue, song and position, paused, and Play carries on from there', async ({ page }) => {
    await leaveOffAtSunrise(page)
    await page.reload()

    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(seekBar(page)).toHaveValue('0.5')
    const audio = await audioState(page)
    expect(audio.paused).toBe(true)
    expect(audio.src).toBe('')
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(queue(page).getByRole('listitem')).toHaveCount(9)
    await expect(queue(page).locator('[aria-current="true"]')).toContainText('Sunrise')
    await queue(page).getByRole('button', { name: 'Close queue' }).click()

    await slowDown(page)
    await player(page).getByRole('button', { name: 'Play', exact: true }).click()
    await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
    // Read at once: at 1/10 speed, a start from 0:00 would still be far below this.
    expect(await page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThanOrEqual(0.5)
  })

  test('opening the app asks for nothing; Play restores folder access first', async ({ page }) => {
    await leaveOffAtSunrise(page)
    await setPermission(page, 'My Music', 'prompt')
    await page.reload()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(page.getByRole('region', { name: 'Folder access' })).toBeVisible()

    await slowDown(page)
    await player(page).getByRole('button', { name: 'Play', exact: true }).click() // the stub grants access when asked
    await expect.poll(async () => (await audioState(page)).paused).toBe(false)
    await expect(page.getByRole('region', { name: 'Folder access' })).toHaveCount(0)
  })

  test('does not resume when the current song is no longer in the library', async ({ page }) => {
    await leaveOffAtSunrise(page)
    await page.evaluate(async () => {
      const root = await navigator.storage.getDirectory()
      const album = await (await (await root.getDirectoryHandle('My Music')).getDirectoryHandle('The Test Tones')).getDirectoryHandle('First Light')
      await album.removeEntry('01 - Sunrise.mp3')
    })
    await nav(page).getByRole('button', { name: 'Sources' }).click()
    await page.getByRole('button', { name: 'Rescan My Music' }).click()
    await expect(page.getByRole('list', { name: 'Music sources' })).toContainText('8 songs', { timeout: 20_000 })
    await page.reload()

    await expect(nav(page).getByRole('button', { name: 'Songs' })).toHaveAttribute('aria-current', 'page')
    await expect(player(page)).toContainText('Nothing playing')
    await expect(player(page).getByRole('button', { name: 'Queue' })).toBeDisabled()
    await expect(player(page).getByRole('alert')).toHaveCount(0)
  })
})
