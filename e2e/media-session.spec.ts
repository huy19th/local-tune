import { expect, test, type Page } from '@playwright/test'
import { installFsStubs, pickFolder, setPermission } from './helpers/fs-stubs'
import { copyFolderToOpfs, FIXTURE_LIBRARY } from './helpers/opfs'
import { showAllPlayerButtons } from './helpers/setup'

/**
 * REQ-PLAY-014: what the app hands the operating system's media controls, read from `navigator.mediaSession`.
 * Playwright can't press real media keys, so the tests call the action handlers the app registered, as the browser
 * does when a key is pressed.
 */

interface MediaLog {
  handlers: Partial<Record<MediaSessionAction, MediaSessionActionHandler>>
  positions: (MediaPositionState | null)[]
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })
const nowPlaying = (page: Page) => page.getByTestId('now-playing-title')
const player = (page: Page) => page.getByRole('contentinfo', { name: 'Player' })
const queue = (page: Page) => page.getByRole('complementary', { name: 'Queue' })

/** Records the action handlers and position states the app gives the Media Session. Call before `page.goto()`. */
async function recordMediaSession(page: Page) {
  await page.addInitScript(() => {
    const log: MediaLog = { handlers: {}, positions: [] }
    ;(window as unknown as { __media: MediaLog }).__media = log
    const { setActionHandler, setPositionState } = MediaSession.prototype
    MediaSession.prototype.setActionHandler = function (action, handler) {
      if (handler) log.handlers[action] = handler
      else delete log.handlers[action]
      setActionHandler.call(this, action, handler)
    }
    MediaSession.prototype.setPositionState = function (state) {
      log.positions.push(state ?? null)
      setPositionState.call(this, state)
    }
  })
}

/** Presses a media key or uses the OS controls: calls the handler for `action`. */
async function mediaAction(page: Page, action: MediaSessionAction, details: Partial<MediaSessionActionDetails> = {}) {
  await page.evaluate(
    ([a, d]) => (window as unknown as { __media: MediaLog }).__media.handlers[a]!({ action: a, ...d }),
    [action, details] as const,
  )
}

const metadata = (page: Page) =>
  page.evaluate(() => {
    const m = navigator.mediaSession.metadata
    return m && { title: m.title, artist: m.artist, album: m.album, artwork: m.artwork.map((a) => ({ src: a.src, type: a.type })) }
  })

const playbackState = (page: Page) => page.evaluate(() => navigator.mediaSession.playbackState)
const lastPosition = (page: Page) => page.evaluate(() => (window as unknown as { __media: MediaLog }).__media.positions.at(-1))
const audioPaused = (page: Page) => page.evaluate(() => document.querySelector('audio')!.paused)

/** Fixture songs are ~1 s long; slow playback 10× so a song stays current while the test acts. */
async function slowDown(page: Page) {
  await page.evaluate(() => {
    const audio = document.querySelector('audio')!
    audio.defaultPlaybackRate = 0.1
    audio.playbackRate = 0.1
    audio.addEventListener('loadstart', () => (audio.playbackRate = 0.1))
  })
}

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
  await recordMediaSession(page)
  await showAllPlayerButtons(page) // REQ-UI-025: these tests use Speed and Sleep timer
  await page.goto('/')
  await copyFolderToOpfs(page, FIXTURE_LIBRARY, 'My Music')
  await pickFolder(page, 'My Music')
  await page.getByRole('button', { name: 'Choose music folder' }).click()
  await expect(page.getByRole('list', { name: 'Music sources' })).toContainText('9 songs', { timeout: 20_000 })
  await slowDown(page)
  await nav(page).getByRole('button', { name: 'Albums' }).click()
  await page.getByRole('button', { name: 'First Light', exact: true }).click()
})

test.describe('REQ-PLAY-014: OS media keys and Media Session', () => {
  test('shows the current song with its cover, the app icon without one, and is cleared with the queue', async ({ page }) => {
    expect(await metadata(page)).toBeNull()
    expect(await playbackState(page)).toBe('none')

    await page.getByRole('button', { name: 'Play album' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect.poll(async () => (await metadata(page))?.artwork[0]?.src).toMatch(/^blob:/)
    const sunrise = (await metadata(page))!
    expect(sunrise).toMatchObject({ title: 'Sunrise', artist: 'The Test Tones', album: 'First Light' })
    // The cached cover itself, readable while the song is current.
    expect(await page.evaluate((src) => fetch(src).then((r) => r.blob()).then((b) => b.type.startsWith('image/')), sunrise.artwork[0]!.src)).toBe(true)

    // Dusk has no cover: the app icon; Sunrise's cover URL is revoked.
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await queue(page).getByRole('button', { name: /^Dusk/ }).click()
    await expect(nowPlaying(page)).toHaveText('Dusk')
    await expect.poll(() => metadata(page)).toMatchObject({ title: 'Dusk', artist: 'The Test Tones', album: 'First Light' })
    expect((await metadata(page))!.artwork).toEqual([{ src: expect.stringMatching(/\/favicon\.svg$/), type: 'image/svg+xml' }])
    expect(await page.evaluate((src) => fetch(src).then(() => 'read', () => 'revoked'), sunrise.artwork[0]!.src)).toBe('revoked')

    for (const title of ['Sunrise', 'Morning', 'Noon', 'Dusk']) {
      await queue(page).getByRole('button', { name: `Remove ${title} from queue` }).click()
    }
    await expect(player(page)).toContainText('Nothing playing')
    await expect.poll(() => metadata(page)).toBeNull()
    expect(await playbackState(page)).toBe('none')
    expect(await lastPosition(page)).toBeNull()
  })

  test('registers play, pause, previous, next and seek to, but no 10-second skips', async ({ page }) => {
    const actions = await page.evaluate(() => Object.keys((window as unknown as { __media: MediaLog }).__media.handlers).sort())
    expect(actions).toEqual(['nexttrack', 'pause', 'play', 'previoustrack', 'seekto'])
  })

  test('play and pause keys act as the Play/Pause button, and the OS shows the state', async ({ page }) => {
    await page.getByRole('button', { name: 'Play album' }).click()
    await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
    expect(await playbackState(page)).toBe('playing')

    await mediaAction(page, 'pause')
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    expect(await audioPaused(page)).toBe(true)
    expect(await playbackState(page)).toBe('paused')

    await mediaAction(page, 'play')
    await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
    expect(await audioPaused(page)).toBe(false)
    expect(await playbackState(page)).toBe('playing')
  })

  test('next and previous keys act as the buttons, following loop', async ({ page }) => {
    await page.getByRole('button', { name: 'Play album' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await mediaAction(page, 'nexttrack')
    await expect(nowPlaying(page)).toHaveText('Morning')
    await mediaAction(page, 'previoustrack')
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    // Loop list: before the first song comes the last one.
    await player(page).getByRole('button', { name: 'Loop: off' }).click()
    await mediaAction(page, 'previoustrack')
    await expect(nowPlaying(page)).toHaveText('Dusk')
    await expect.poll(() => metadata(page)).toMatchObject({ title: 'Dusk' })
    await mediaAction(page, 'nexttrack')
    await expect(nowPlaying(page)).toHaveText('Sunrise')
  })

  test('seeking from the OS moves the position; position, duration and speed are reported', async ({ page }) => {
    await page.getByRole('button', { name: 'Play album' }).click()
    await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
    await mediaAction(page, 'pause')
    await mediaAction(page, 'seekto', { seekTime: 0.6 })
    await expect(player(page).getByRole('slider', { name: 'Seek' })).toHaveValue('0.6')
    expect(await page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeCloseTo(0.6, 1)
    const position = (await lastPosition(page))!
    expect(position.position).toBeCloseTo(0.6, 5)
    expect(position.duration).toBeGreaterThan(0.9)
    expect(position.playbackRate).toBe(1)

    await player(page).getByRole('button', { name: /^Playback speed/ }).click()
    await page.getByRole('menu', { name: 'Playback speed' }).getByRole('menuitemradio', { name: '1.5x' }).click()
    await expect.poll(async () => (await lastPosition(page))?.playbackRate).toBe(1.5)
  })

  test('the play key asks for folder access when needed (REQ-SRC-003)', async ({ page }) => {
    await page.getByRole('button', { name: 'Play album' }).click()
    // Pause only once it plays: like the button, the key does nothing while a song loads (slower with the visualizer).
    await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
    await mediaAction(page, 'pause')
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    await setPermission(page, 'My Music', 'prompt')
    await page.reload() // the session comes back paused, its folder without access (REQ-PLAY-009)
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(page.getByRole('region', { name: 'Folder access' })).toBeVisible()
    await expect.poll(() => metadata(page)).toMatchObject({ title: 'Sunrise' })
    expect(await playbackState(page)).toBe('paused')

    await slowDown(page)
    await mediaAction(page, 'play') // the stub grants access when asked
    await expect.poll(() => audioPaused(page)).toBe(false)
    await expect(page.getByRole('region', { name: 'Folder access' })).toHaveCount(0)
    expect(await playbackState(page)).toBe('playing')
  })

  test('a pause from the sleep timer shows as paused (REQ-PLAY-013)', async ({ page }) => {
    await page.clock.install()
    await page.reload()
    await slowDown(page)
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await page.getByRole('button', { name: 'First Light', exact: true }).click()
    await page.getByRole('button', { name: 'Play album' }).click()
    await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
    await player(page).getByRole('button', { name: /^Sleep timer/ }).click()
    await page.getByRole('menu', { name: 'Sleep timer' }).getByRole('menuitemradio', { name: '15 minutes' }).click()

    await page.clock.fastForward('15:01')
    await expect(player(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    expect(await playbackState(page)).toBe('paused')
  })
})
