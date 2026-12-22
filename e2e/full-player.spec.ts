import { expect, test, type Page } from '@playwright/test'
import { contrastRatio } from '../src/features/accent/color'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown, songList } from './helpers/setup'

/**
 * REQ-UI-026: the full-screen player (Cover, Lyrics, Visualizer), which took the place of the Now playing panel
 * (REQ-UI-018), the large lyrics view (REQ-LYR-004), the visualizer in the player bar (REQ-UI-009) and the Mood strip
 * (REQ-UI-013). REQ-UI-025: the player bar's extra buttons, chosen in Settings.
 *
 * The tests watch the Web Audio graph the app builds: every AudioContext and AnalyserNode is kept on `window.__audio`.
 */

interface AudioLog {
  contexts: AudioContext[]
  analysers: AnalyserNode[]
}

async function recordWebAudio(page: Page) {
  await page.addInitScript(() => {
    const log: AudioLog = { contexts: [], analysers: [] }
    ;(window as unknown as { __audio: AudioLog }).__audio = log
    const Original = window.AudioContext
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options)
        log.contexts.push(this)
      }
    }
    const { createAnalyser } = AudioContext.prototype
    Original.prototype.createAnalyser = function () {
      const analyser = createAnalyser.call(this)
      log.analysers.push(analyser)
      return analyser
    }
  })
}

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

const rgb = (color: string) => {
  const [r, g, b] = color.match(/[\d.]+/g)!.map(Number)
  return { r: r!, g: g!, b: b! }
}

const fullPlayer = (page: Page) => page.getByRole('dialog', { name: 'Now playing' })
const openButton = (page: Page) => player(page).getByRole('button', { name: 'Open full-screen player' })
const viewButton = (page: Page, name: 'Cover' | 'Lyrics' | 'Visualizer') =>
  fullPlayer(page).getByRole('group', { name: 'View' }).getByRole('button', { name, exact: true })
const visualizer = (page: Page) => page.getByTestId('visualizer')
const styleChoice = (page: Page) => page.getByRole('radiogroup', { name: 'Visualizer style' })
const contextCount = (page: Page) => page.evaluate(() => (window as unknown as { __audio: AudioLog }).__audio.contexts.length)
const lyricsPanel = (page: Page) => page.getByRole('complementary', { name: 'Lyrics' })

/** How many of the canvas's pixels are drawn on (not transparent). */
const drawnPixels = (page: Page) =>
  visualizer(page).evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    let n = 0
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) n++
    return n
  })
const snapshot = (page: Page) => visualizer(page).evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())

/** Loudness of what the analyser hears: the highest sample over the next 400 ms (0–1). */
const loudness = (page: Page) =>
  page.evaluate(async () => {
    const analyser = (window as unknown as { __audio: AudioLog }).__audio.analysers[0]!
    const data = new Float32Array(analyser.fftSize)
    let peak = 0
    for (let i = 0; i < 10; i++) {
      analyser.getFloatTimeDomainData(data)
      for (const v of data) peak = Math.max(peak, Math.abs(v))
      await new Promise((resolve) => setTimeout(resolve, 40))
    }
    return peak
  })

async function play(page: Page, title: string) {
  await nav(page).getByRole('button', { name: 'Songs' }).click()
  await slowDown(page)
  await songList(page).getByRole('button', { name: `Play ${title}` }).click()
  await expect(nowPlaying(page)).toHaveText(title)
}

async function open(page: Page) {
  await openButton(page).click()
  await expect(fullPlayer(page)).toBeVisible()
}

async function openSettings(page: Page) {
  await nav(page).getByRole('button', { name: 'Settings', exact: true }).click()
}

test.beforeEach(async ({ page }) => {
  await recordWebAudio(page)
  await addFixtureLibrary(page)
})

test.describe('REQ-UI-026: full-screen player', () => {
  test('the cover opens it over the whole window, on Cover; the chevron, Escape and Back close it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await play(page, 'Noon')
    const scroller = page.locator('main')
    const scrolled = await scroller.evaluate((el) => el.scrollTop)

    await open(page)
    await expect(openButton(page)).toHaveAttribute('aria-haspopup', 'dialog')
    // Slides up, then covers the window, the player bar included.
    await expect.poll(async () => Math.round((await fullPlayer(page).boundingBox())!.y)).toBe(0)
    const box = (await fullPlayer(page).boundingBox())!
    expect([box.x, Math.round(box.width), Math.round(box.height)]).toEqual([0, 1280, 720])
    await expect(viewButton(page, 'Cover')).toHaveAttribute('aria-pressed', 'true')
    await expect(viewButton(page, 'Lyrics')).toHaveAttribute('aria-pressed', 'false')
    await expect(fullPlayer(page).locator('.full-player-cover .cover')).toBeVisible()
    await expect(fullPlayer(page).getByTestId('full-player-title')).toHaveText('Noon')
    await expect(fullPlayer(page).getByRole('button', { name: 'The Test Tones' })).toBeVisible()
    await expect(fullPlayer(page).getByRole('button', { name: 'First Light' })).toBeVisible()
    for (const name of ['Shuffle', 'Previous', 'Pause', 'Next', 'Loop: off', 'Queue']) {
      await expect(fullPlayer(page).getByRole('button', { name, exact: true })).toBeVisible()
    }
    // Lyrics is a view here, not a button among the extras.
    await expect(fullPlayer(page).locator('.full-player-extras').getByRole('button', { name: 'Lyrics' })).toHaveCount(0)

    // It follows the player.
    await fullPlayer(page).getByRole('button', { name: 'Next', exact: true }).click()
    await expect(fullPlayer(page).getByTestId('full-player-title')).not.toHaveText('Noon')
    await expect(fullPlayer(page).getByTestId('full-player-title')).toHaveText(await nowPlaying(page).innerText())

    await fullPlayer(page).getByRole('button', { name: 'Close player' }).click()
    await expect(fullPlayer(page)).toHaveCount(0)
    expect(await scroller.evaluate((el) => el.scrollTop)).toBe(scrolled)
    await open(page)
    await page.keyboard.press('Escape')
    await expect(fullPlayer(page)).toHaveCount(0)
    await open(page)
    await page.goBack()
    await expect(fullPlayer(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Songs', level: 1 })).toBeVisible()
    // It opens on Cover again.
    await open(page)
    await viewButton(page, 'Lyrics').click()
    await page.keyboard.press('Escape')
    await expect(fullPlayer(page)).toHaveCount(0)
    await open(page)
    await expect(viewButton(page, 'Cover')).toHaveAttribute('aria-pressed', 'true')
  })

  test('closes at once with reduced motion; the artist and album open their pages; Queue opens the queue', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await play(page, 'Noon')
    await open(page)
    expect(await fullPlayer(page).evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
    await fullPlayer(page).getByRole('button', { name: 'The Test Tones' }).click()
    await expect(fullPlayer(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'The Test Tones', level: 1 })).toBeVisible()

    await open(page)
    await fullPlayer(page).getByRole('button', { name: 'First Light' }).click()
    await expect(page.getByRole('heading', { name: 'First Light', level: 1 })).toBeVisible()

    await open(page)
    await fullPlayer(page).getByRole('button', { name: 'Queue' }).click()
    await expect(fullPlayer(page)).toHaveCount(0)
    await expect(page.getByRole('complementary', { name: 'Queue' })).toBeVisible()
  })

  test('Lyrics: large, bold, left-aligned, readable; follows the player; the lyrics panel’s Expand opens it', async ({ page }) => {
    await writeOpfsText(page, 'The Test Tones/First Light/03 - NOON.lrc', 'First plain line\nSecond plain line\n')
    await play(page, 'Noon')
    await player(page).getByRole('button', { name: 'Lyrics', exact: true }).click()
    await lyricsPanel(page).getByRole('button', { name: 'Expand lyrics' }).click()
    await expect(fullPlayer(page)).toBeVisible()
    await expect(viewButton(page, 'Lyrics')).toHaveAttribute('aria-pressed', 'true')

    const line = fullPlayer(page).getByText('First plain line')
    await expect(line).toBeVisible()
    const style = await line.evaluate((el) => {
      const s = getComputedStyle(el)
      return { size: parseFloat(s.fontSize), weight: Number(s.fontWeight), align: s.textAlign, color: s.color }
    })
    expect(style.size).toBeGreaterThanOrEqual(30)
    expect(style.weight).toBeGreaterThanOrEqual(700)
    expect(style.align).toMatch(/left|start/)
    const bg = rgb(await fullPlayer(page).evaluate((el) => getComputedStyle(el).backgroundColor))
    expect(contrastRatio(rgb(style.color), bg)).toBeGreaterThanOrEqual(4.5)

    await fullPlayer(page).getByRole('button', { name: 'Next', exact: true }).click()
    await expect(fullPlayer(page).getByTestId('full-player-title')).not.toHaveText('Noon')
    await expect(fullPlayer(page)).toContainText('No lyrics found')
    await viewButton(page, 'Cover').click()
    await expect(fullPlayer(page)).not.toContainText('No lyrics found')
  })

  test('Lyrics, timed: the line being sung in the text color, the others muted, all readable, not clickable', async ({ page }) => {
    await writeOpfsText(page, 'The Test Tones/First Light/01 - Sunrise.lrc', '[00:00.00]Zero\n[00:00.40]Four\n[00:00.80]Eight\n')
    await play(page, 'Sunrise')
    await open(page)
    await viewButton(page, 'Lyrics').click()
    const current = fullPlayer(page).locator('li[aria-current="true"] > span')
    await expect(current).toHaveText('Zero')
    const bg = rgb(await fullPlayer(page).evaluate((el) => getComputedStyle(el).backgroundColor))
    for (const span of await fullPlayer(page).locator('.lyrics-timed li > span').all()) {
      const color = rgb(await span.evaluate((el) => getComputedStyle(el).color))
      expect(contrastRatio(color, bg)).toBeGreaterThanOrEqual(4.5)
    }
    await expect(fullPlayer(page).locator('.lyrics-timed button')).toHaveCount(0)
  })

  test('with "Accent from cover art" on, the background takes the cover’s color, the text still readable', async ({ page }) => {
    await writeOpfsText(page, 'The Test Tones/First Light/03 - NOON.lrc', 'First plain line\nSecond plain line\n')
    await openSettings(page)
    await page.getByRole('switch', { name: 'Accent from cover art' }).click()
    await play(page, 'Noon')
    await open(page)
    await viewButton(page, 'Lyrics').click()
    await expect.poll(() => fullPlayer(page).getAttribute('data-tint')).not.toBeNull()
    const bg = rgb(await fullPlayer(page).evaluate((el) => getComputedStyle(el).backgroundColor))
    for (const el of [
      fullPlayer(page).getByText('First plain line'),
      fullPlayer(page).getByTestId('full-player-title'),
      fullPlayer(page).locator('.full-player-meta'),
    ]) {
      const color = rgb(await el.evaluate((node) => getComputedStyle(node).color))
      expect(contrastRatio(color, bg)).toBeGreaterThanOrEqual(4.5)
    }
  })

  test('Visualizer: the audio graph is only built when it is shown; Bars draws while playing, stops while paused', async ({ page }) => {
    await play(page, 'Sunrise')
    await open(page)
    expect(await contextCount(page)).toBe(0)
    await viewButton(page, 'Visualizer').click()
    await expect(visualizer(page)).toHaveAttribute('data-style', 'bars')
    await expect(visualizer(page)).toHaveAttribute('data-state', 'drawing')
    await expect.poll(() => drawnPixels(page)).toBeGreaterThan(0)
    const first = await snapshot(page)
    await expect.poll(() => snapshot(page)).not.toBe(first)

    await fullPlayer(page).getByRole('button', { name: 'Pause' }).click()
    await expect(visualizer(page)).toHaveAttribute('data-state', 'idle')
    expect(await drawnPixels(page)).toBe(0)
    await fullPlayer(page).getByRole('button', { name: 'Play', exact: true }).click()
    await expect(visualizer(page)).toHaveAttribute('data-state', 'drawing')
    // One context, routed once, however often it plays or the view is shown.
    await viewButton(page, 'Cover').click()
    await viewButton(page, 'Visualizer').click()
    expect(await contextCount(page)).toBe(1)
  })

  test('Visualizer: Wave is a flat line while paused, Mood draws its scene; the style is remembered', async ({ page }) => {
    await play(page, 'Sunrise')
    await open(page)
    await viewButton(page, 'Visualizer').click()
    await styleChoice(page).getByText('Wave', { exact: true }).click()
    await expect(visualizer(page)).toHaveAttribute('data-style', 'wave')
    await expect(visualizer(page)).toHaveAttribute('data-state', 'drawing')
    await fullPlayer(page).getByRole('button', { name: 'Pause' }).click()
    await expect(visualizer(page)).toHaveAttribute('data-state', 'idle')
    const rows = await visualizer(page).evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      const drawn = new Set<number>()
      for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) drawn.add(Math.floor((i - 3) / 4 / canvas.width))
      return { rows: [...drawn], height: canvas.height }
    })
    expect(rows.rows.length).toBeGreaterThan(0)
    for (const row of rows.rows) expect(Math.abs(row - rows.height / 2)).toBeLessThanOrEqual(4)

    await styleChoice(page).getByText('Mood', { exact: true }).click()
    await fullPlayer(page).getByRole('button', { name: 'Play', exact: true }).click()
    await expect(visualizer(page)).toHaveAttribute('data-state', 'drawing')
    await expect(visualizer(page)).toHaveAttribute('data-mood', /calm|dreamy|energetic|intense/)
    await expect.poll(() => drawnPixels(page)).toBeGreaterThan(0)

    await page.keyboard.press('Escape')
    await open(page)
    await viewButton(page, 'Visualizer').click()
    await expect(styleChoice(page).getByRole('radio', { name: 'Mood' })).toBeChecked()
  })

  test('Visualizer: keeps the volume and pitch, and the song plays on when the view goes', async ({ page }) => {
    await play(page, 'Sunrise')
    await open(page)
    await viewButton(page, 'Visualizer').click()
    await expect(visualizer(page)).toHaveAttribute('data-state', 'drawing')
    // The volume slider still sets what is heard: the analyser sits after the element's volume.
    await page.evaluate(() => (document.querySelector('audio')!.playbackRate = 0.1))
    await fullPlayer(page).getByRole('slider', { name: 'Volume' }).fill('1')
    await expect.poll(() => loudness(page)).toBeGreaterThan(0.05)
    const loud = await loudness(page)
    await fullPlayer(page).getByRole('slider', { name: 'Volume' }).fill('0.1')
    await expect.poll(() => loudness(page)).toBeLessThan(loud / 4)
    expect(await page.evaluate(() => document.querySelector('audio')!.preservesPitch)).toBe(true)

    await page.keyboard.press('Escape')
    await expect(fullPlayer(page)).toHaveCount(0)
    expect(await page.evaluate(() => document.querySelector('audio')!.paused)).toBe(false)
    expect(await page.evaluate(() => (window as unknown as { __audio: AudioLog }).__audio.contexts[0]!.state)).toBe('running')
  })

  test('Visualizer with reduced motion: the cover instead, the style choice disabled, no audio graph', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await play(page, 'Sunrise')
    await open(page)
    await viewButton(page, 'Visualizer').click()
    await expect(visualizer(page)).toHaveCount(0)
    await expect(fullPlayer(page).locator('.full-visualizer-still .cover')).toBeVisible()
    await expect(styleChoice(page).getByRole('radio', { name: 'Bars' })).toBeDisabled()
    await expect(styleChoice(page)).toHaveAttribute('title', 'Off because your system is set to reduce motion.')
    expect(await contextCount(page)).toBe(0)
  })
})

test.describe('REQ-UI-025: simpler player bar', () => {
  const extras = (page: Page) => player(page).locator('.player-extras')
  const buttons = (page: Page) => page.getByRole('group', { name: 'Player buttons' })

  test('by default: Sound, Lyrics and Queue; no speed, sleep timer, visualizer or Now playing button', async ({ page }) => {
    await play(page, 'Sunrise')
    await expect(extras(page).getByRole('button', { name: /^Sound/ })).toBeVisible()
    await expect(extras(page).getByRole('button', { name: 'Lyrics', exact: true })).toBeVisible()
    await expect(extras(page).getByRole('button', { name: 'Queue', exact: true })).toBeVisible()
    await expect(extras(page).getByRole('button', { name: /Playback speed|Sleep timer|Now playing/ })).toHaveCount(0)
    await expect(player(page).locator('canvas')).toHaveCount(0)
    await expect(page.getByRole('complementary', { name: 'Now playing' })).toHaveCount(0)

    await openSettings(page)
    for (const [name, checked] of [['Speed', false], ['Sleep timer', false], ['Sound', true], ['Lyrics', true]] as const) {
      await expect(buttons(page).getByRole('checkbox', { name })).toBeChecked({ checked })
    }
  })

  test('a button turned on shows in the bar and the full-screen player; Speed off sets 1x, Sleep timer off stops it', async ({ page }) => {
    await openSettings(page)
    await buttons(page).getByText('Speed', { exact: true }).click()
    await buttons(page).getByText('Sleep timer', { exact: true }).click()
    await buttons(page).getByText('Lyrics', { exact: true }).click()
    await play(page, 'Sunrise')
    const speed = extras(page).getByRole('button', { name: /^Playback speed/ })
    const sleep = extras(page).getByRole('button', { name: /^Sleep timer/ })
    await expect(extras(page).getByRole('button', { name: 'Lyrics', exact: true })).toHaveCount(0)

    await speed.click()
    await page.getByRole('menu', { name: 'Playback speed' }).getByRole('menuitemradio', { name: '1.5x' }).click()
    // (slowDown() keeps the element itself at 0.1x, so the button says what the player's speed is.)
    await expect(speed).toHaveAttribute('title', 'Playback speed: 1.5x')
    await sleep.click()
    await page.getByRole('menu', { name: 'Sleep timer' }).getByRole('menuitemradio', { name: '15 minutes' }).click()
    await expect(sleep).toHaveAccessibleName(/left$/)
    await open(page)
    await expect(fullPlayer(page).getByRole('button', { name: /^Playback speed/ })).toBeVisible()
    await expect(fullPlayer(page).getByRole('button', { name: /^Sleep timer/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(fullPlayer(page)).toHaveCount(0)

    await openSettings(page)
    await buttons(page).getByText('Speed', { exact: true }).click()
    await buttons(page).getByText('Sleep timer', { exact: true }).click()
    await expect(speed).toHaveCount(0)
    await expect(sleep).toHaveCount(0)
    // Back on: the speed is 1x and the timer is off.
    await buttons(page).getByText('Speed', { exact: true }).click()
    await buttons(page).getByText('Sleep timer', { exact: true }).click()
    await expect(speed).toHaveAttribute('title', 'Playback speed: 1x')
    await expect(sleep).toHaveAccessibleName('Sleep timer: off')
  })
})
