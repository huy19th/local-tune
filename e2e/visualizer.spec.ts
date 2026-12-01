import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown } from './helpers/setup'

/**
 * REQ-UI-009: the visualizer in the player bar. The tests watch the Web Audio graph the app builds: every
 * AudioContext and AnalyserNode created is kept on `window.__audio`.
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

const visualizer = (page: Page) => page.getByTestId('visualizer')
const option = (page: Page) => page.getByRole('radiogroup', { name: 'Visualizer' })
const contextCount = (page: Page) => page.evaluate(() => (window as unknown as { __audio: AudioLog }).__audio.contexts.length)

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

async function chooseVisualizer(page: Page, label: 'Off' | 'Bars' | 'Wave') {
  await nav(page).getByRole('button', { name: 'Settings', exact: true }).click()
  await option(page).getByText(label, { exact: true }).click()
  await expect(option(page).getByRole('radio', { name: label })).toBeChecked()
}

async function playSunrise(page: Page) {
  await nav(page).getByRole('button', { name: 'Songs' }).click()
  await slowDown(page)
  await page.getByRole('button', { name: 'Play Sunrise' }).click()
  await expect(nowPlaying(page)).toHaveText('Sunrise')
}

test.beforeEach(async ({ page }) => {
  await recordWebAudio(page)
  await addFixtureLibrary(page)
})

test.describe('REQ-UI-009: visualizer', () => {
  test('is off by default and leaves the audio path alone', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Settings', exact: true }).click()
    await expect(option(page).getByRole('radio', { name: 'Off' })).toBeChecked()
    await playSunrise(page)
    await expect(visualizer(page)).toHaveCount(0)
    expect(await contextCount(page)).toBe(0)
  })

  test('Bars: draws from the sound while playing, stops and clears while paused', async ({ page }) => {
    await chooseVisualizer(page, 'Bars')
    await playSunrise(page)
    await expect(visualizer(page)).toHaveAttribute('data-state', 'drawing')
    await expect.poll(() => drawnPixels(page)).toBeGreaterThan(0)
    // Drawn in the accent color.
    expect(await visualizer(page).evaluate((el) => getComputedStyle(el).color)).toBe(
      await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--accent').trim()).then(async (accent) =>
        page.evaluate((c) => {
          const probe = document.createElement('span')
          probe.style.color = c
          document.body.append(probe)
          const color = getComputedStyle(probe).color
          probe.remove()
          return color
        }, accent),
      ),
    )
    // Changing frames while the song plays.
    const first = await snapshot(page)
    await expect.poll(() => snapshot(page)).not.toBe(first)

    await player(page).getByRole('button', { name: 'Pause' }).click()
    await expect(visualizer(page)).toHaveAttribute('data-state', 'idle')
    expect(await drawnPixels(page)).toBe(0)
    const paused = await snapshot(page)
    await page.waitForTimeout(300)
    expect(await snapshot(page)).toBe(paused)

    await player(page).getByRole('button', { name: 'Play', exact: true }).click()
    await expect(visualizer(page)).toHaveAttribute('data-state', 'drawing')
    // One context, routed once, however often it plays.
    expect(await contextCount(page)).toBe(1)
  })

  test('Wave: a moving line while playing, a flat line while paused', async ({ page }) => {
    await chooseVisualizer(page, 'Wave')
    await playSunrise(page)
    await expect(visualizer(page)).toHaveAttribute('data-mode', 'wave')
    await expect(visualizer(page)).toHaveAttribute('data-state', 'drawing')
    await player(page).getByRole('button', { name: 'Pause' }).click()
    await expect(visualizer(page)).toHaveAttribute('data-state', 'idle')
    // A flat line across the middle and nothing else.
    const rows = await visualizer(page).evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      const drawn = new Set<number>()
      for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) drawn.add(Math.floor((i - 3) / 4 / canvas.width))
      return { rows: [...drawn], height: canvas.height }
    })
    expect(rows.rows.length).toBeGreaterThan(0)
    for (const row of rows.rows) expect(Math.abs(row - rows.height / 2)).toBeLessThanOrEqual(3)
  })

  test('keeps the volume, speed and pitch, and keeps playing when turned off', async ({ page }) => {
    await chooseVisualizer(page, 'Bars')
    await playSunrise(page)
    await expect(visualizer(page)).toHaveAttribute('data-state', 'drawing')

    // The volume slider still sets what is heard: the analyser sits after the element's volume.
    await page.evaluate(() => (document.querySelector('audio')!.playbackRate = 0.1))
    await player(page).getByRole('slider', { name: 'Volume' }).fill('1')
    await expect.poll(() => loudness(page)).toBeGreaterThan(0.05)
    const loud = await loudness(page)
    await player(page).getByRole('slider', { name: 'Volume' }).fill('0.1')
    await expect.poll(() => loudness(page)).toBeLessThan(loud / 4)

    const audio = await page.evaluate(() => {
      const a = document.querySelector('audio')!
      return { volume: a.volume, preservesPitch: a.preservesPitch }
    })
    expect(audio).toEqual({ volume: 0.1, preservesPitch: true })

    // Off: the drawing goes, the song plays on through the same graph.
    await chooseVisualizer(page, 'Off')
    await expect(visualizer(page)).toHaveCount(0)
    expect(await page.evaluate(() => document.querySelector('audio')!.paused)).toBe(false)
    expect(await page.evaluate(() => (window as unknown as { __audio: AudioLog }).__audio.contexts[0]!.state)).toBe('running')
    await expect(nowPlaying(page)).toHaveText('Sunrise')
  })

  test('is off, and says why, when the user prefers reduced motion', async ({ page }) => {
    await chooseVisualizer(page, 'Bars')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(option(page).getByRole('radio', { name: 'Bars' })).toBeDisabled()
    await expect(option(page).getByRole('radio', { name: 'Off' })).toBeChecked()
    await expect(option(page)).toContainText('Off because your system is set to reduce motion.')
    await playSunrise(page)
    await expect(visualizer(page)).toHaveCount(0)

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(visualizer(page)).toBeVisible()
  })

  test('is hidden in narrow windows', async ({ page }) => {
    await chooseVisualizer(page, 'Bars')
    await playSunrise(page)
    await expect(visualizer(page)).toBeVisible()
    await page.setViewportSize({ width: 900, height: 720 })
    await expect(visualizer(page)).toHaveCount(0)
    await page.setViewportSize({ width: 901, height: 720 })
    await expect(visualizer(page)).toBeVisible()
    // Every control in the player bar keeps its full size next to it (REQ-AUD-003 added the Sound button).
    for (const button of await player(page).locator('.player-extras > button').all()) {
      expect((await button.boundingBox())!.width).toBeGreaterThanOrEqual(33)
    }
  })
})
