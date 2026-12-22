import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, player, showAllPlayerButtons, slowDown } from './helpers/setup'
import { contextCount, eqFilters, loudness, recordWebAudio } from './helpers/webAudio'

/** REQ-AUD-001, REQ-AUD-002, REQ-AUD-003: the sound settings, in the popup of the player bar's Sound button. */

const soundButton = (page: Page) => player(page).getByRole('button', { name: /^Sound:/ })
const sound = (page: Page) => page.getByRole('dialog', { name: 'Sound' })
const eqSwitch = (page: Page) => page.getByRole('switch', { name: 'Equalizer' })
const eqGroup = (page: Page) => page.getByRole('group', { name: 'Equalizer settings' })
const effects = (page: Page) => page.getByRole('radiogroup', { name: 'Effect' })
const audioState = (page: Page) =>
  page.evaluate(() => {
    const a = document.querySelector('audio')!
    return { paused: a.paused, rate: a.playbackRate, preservesPitch: a.preservesPitch, time: a.currentTime }
  })

/** Opens the Sound popup, unless it is open already. */
async function openSettings(page: Page) {
  if ((await soundButton(page).getAttribute('aria-expanded')) !== 'true') await soundButton(page).click()
  await expect(sound(page)).toBeVisible()
}

async function playSunrise(page: Page) {
  await nav(page).getByRole('button', { name: 'Songs' }).click()
  await slowDown(page)
  await page.getByRole('button', { name: 'Play Sunrise' }).click()
  await expect(nowPlaying(page)).toHaveText('Sunrise')
}

test.beforeEach(async ({ page }) => {
  await recordWebAudio(page)
  await showAllPlayerButtons(page) // REQ-UI-025: the effects test reads the Speed button
  await addFixtureLibrary(page)
})

test.describe('REQ-AUD-001: equalizer', () => {
  test('is off by default and leaves the audio path alone', async ({ page }) => {
    await openSettings(page)
    await expect(eqSwitch(page)).toHaveAttribute('aria-checked', 'false')
    await expect(eqGroup(page)).toHaveCount(0)
    await expect(effects(page).getByRole('radio', { name: 'Off' })).toBeChecked()
    await playSunrise(page)
    expect(await contextCount(page)).toBe(0)
  })

  test('presets, sliders and Reset set the filters at once, and are remembered', async ({ page }) => {
    await playSunrise(page)
    await openSettings(page)
    await eqSwitch(page).click()
    const preset = eqGroup(page).getByLabel('Preset')
    await expect(preset).toHaveValue('Flat')
    await expect(eqGroup(page).getByRole('slider')).toHaveCount(11)
    await expect.poll(() => eqFilters(page)).toEqual([
      { type: 'lowshelf', frequency: 31, gain: 0 },
      ...[62, 125, 250, 500, 1000, 2000, 4000, 8000].map((frequency) => ({ type: 'peaking', frequency, gain: 0 })),
      { type: 'highshelf', frequency: 16000, gain: 0 },
    ])

    await preset.selectOption('Rock')
    await expect(eqGroup(page).getByRole('slider', { name: 'Preamp' })).toHaveValue('-5')
    await expect(eqGroup(page).getByRole('slider', { name: '31 Hz' })).toHaveValue('5')
    await expect.poll(async () => (await eqFilters(page)).map((f) => f.gain)).toEqual([5, 4, 3, 1, -1, -1, 1, 3, 4, 5])

    // Arrow keys move the slider, not the song or the volume.
    const before = await page.evaluate(() => document.querySelector('audio')!.volume)
    await eqGroup(page).getByRole('slider', { name: '1 kHz' }).focus()
    await page.keyboard.press('ArrowUp')
    await expect(eqGroup(page).getByRole('slider', { name: '1 kHz' })).toHaveValue('0')
    await expect(preset).toHaveValue('Custom')
    expect(await page.evaluate(() => document.querySelector('audio')!.volume)).toBe(before)
    await expect.poll(async () => (await eqFilters(page))[5]!.gain).toBe(0)

    // The song kept playing through every change.
    expect((await audioState(page)).paused).toBe(false)
    await expect(nowPlaying(page)).toHaveText('Sunrise')

    await page.reload()
    await openSettings(page)
    await expect(eqSwitch(page)).toHaveAttribute('aria-checked', 'true')
    await expect(eqGroup(page).getByLabel('Preset')).toHaveValue('Custom')
    await eqGroup(page).getByRole('button', { name: 'Reset' }).click()
    await expect(eqGroup(page).getByLabel('Preset')).toHaveValue('Flat')
  })

  test('turned off, it goes flat and the song plays on at the same volume and speed', async ({ page }) => {
    await openSettings(page)
    await eqSwitch(page).click()
    await eqGroup(page).getByLabel('Preset').selectOption('Bass boost')
    await playSunrise(page)
    await expect.poll(async () => (await eqFilters(page))[0]?.gain).toBe(6)
    await expect.poll(() => loudness(page)).toBeGreaterThan(0.01)

    await openSettings(page)
    await eqSwitch(page).click()
    await expect.poll(async () => (await eqFilters(page)).every((f) => f.gain === 0)).toBe(true)
    const state = await audioState(page)
    expect(state).toMatchObject({ paused: false, preservesPitch: true })
    expect(state.rate).toBeCloseTo(0.1)
  })
})

test.describe('REQ-AUD-002: sound effects', () => {
  test('Nightcore and Slowed + reverb set the speed with the pitch following it; Off gives the user’s speed back', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await openSettings(page)

    await effects(page).getByText('Nightcore', { exact: true }).click()
    await expect(effects(page)).toContainText('Faster and higher.')
    await expect(page.getByRole('slider', { name: 'Amount' })).toHaveValue('60')
    await expect.poll(() => audioState(page)).toMatchObject({ rate: 1.15, preservesPitch: false })
    const speed = player(page).getByRole('button', { name: /Playback speed/ })
    await expect(speed).toBeDisabled()
    await expect(speed).toHaveAccessibleName('Playback speed: 1.15x, set by the sound effect')

    await page.getByRole('slider', { name: 'Amount' }).fill('100')
    await expect.poll(async () => (await audioState(page)).rate).toBe(1.25)

    await effects(page).getByText('Slowed + reverb', { exact: true }).click()
    await expect.poll(() => audioState(page)).toMatchObject({ rate: 0.8, preservesPitch: false })

    await effects(page).getByText('Off', { exact: true }).click()
    await expect.poll(() => audioState(page)).toMatchObject({ rate: 1, preservesPitch: true })
    await expect(speed).toBeEnabled()
    await expect(page.getByRole('slider', { name: 'Amount' })).toHaveCount(0)
  })

  for (const effect of ['Lo-fi', 'Reverb', '8D', 'Karaoke']) {
    test(`${effect}: the song keeps playing and is heard, remembered after a reload`, async ({ page }) => {
      await openSettings(page)
      await effects(page).getByText(effect, { exact: true }).click()
      await playSunrise(page)
      expect(await contextCount(page)).toBe(1)
      await expect.poll(() => loudness(page)).toBeGreaterThan(0.005)
      const start = (await audioState(page)).time
      await expect.poll(async () => (await audioState(page)).time).toBeGreaterThan(start)

      await page.reload()
      await openSettings(page)
      await expect(effects(page).getByRole('radio', { name: effect, exact: true })).toBeChecked()
    })
  }

  test('Karaoke says when it works', async ({ page }) => {
    await openSettings(page)
    await effects(page).getByText('Karaoke', { exact: true }).click()
    await expect(effects(page)).toContainText('Only works on stereo songs with the vocals in the center.')
  })

  test('works together with the equalizer', async ({ page }) => {
    await openSettings(page)
    await eqSwitch(page).click()
    await eqGroup(page).getByLabel('Preset').selectOption('Vocal')
    await effects(page).getByText('Reverb', { exact: true }).click()
    await playSunrise(page)
    await expect.poll(async () => (await eqFilters(page))[4]?.gain).toBe(3)
    await expect.poll(() => loudness(page)).toBeGreaterThan(0.005)
  })
})

test.describe('REQ-AUD-003: Sound button in the player bar', () => {
  test('is the only place for the sound settings, and says what is on', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Settings', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Sound' })).toHaveCount(0)

    await expect(soundButton(page)).toHaveAccessibleName('Sound: off')
    await expect(soundButton(page)).not.toHaveClass(/is-active/)
    await openSettings(page)
    await expect(eqSwitch(page)).toBeFocused()
    await eqSwitch(page).click()
    await eqGroup(page).getByLabel('Preset').selectOption('Rock')
    await effects(page).getByText('Reverb', { exact: true }).click()
    await expect(soundButton(page)).toHaveAccessibleName('Sound: Rock, Reverb')
    await expect(soundButton(page)).toHaveAttribute('title', 'Sound: Rock, Reverb')
    await expect(soundButton(page)).toHaveClass(/is-active/)
  })

  test('explains the Amount slider for the chosen effect', async ({ page }) => {
    await openSettings(page)
    await effects(page).getByText('Lo-fi', { exact: true }).click()
    await expect(page.getByRole('slider', { name: 'Amount' })).toHaveAccessibleDescription('Amount: how much crackle, muffle and wobble.')
    await effects(page).getByText('Nightcore', { exact: true }).click()
    await expect(sound(page)).toContainText('Amount: how much faster and higher, up to 1.25x.')
  })

  test('closes with Escape (back to the button) or a click outside', async ({ page }) => {
    await openSettings(page)
    await page.keyboard.press('Escape')
    await expect(sound(page)).toBeHidden()
    await expect(soundButton(page)).toBeFocused()

    await openSettings(page)
    await page.getByRole('heading', { level: 1 }).click()
    await expect(sound(page)).toBeHidden()
  })

  test('arrow keys on its sliders don’t seek or change the volume', async ({ page }) => {
    await playSunrise(page)
    await openSettings(page)
    await effects(page).getByText('Reverb', { exact: true }).click()
    const before = await page.evaluate(() => document.querySelector('audio')!.volume)
    await page.getByRole('slider', { name: 'Amount' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('slider', { name: 'Amount' })).toHaveValue('65')
    expect(await page.evaluate(() => document.querySelector('audio')!.volume)).toBe(before)
  })

  test('on phones it is in the full-screen player and opens full width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('.tab-bar').getByRole('button', { name: 'Songs' }).click()
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await player(page).getByRole('button', { name: 'Open player' }).click()
    const sheet = page.getByRole('dialog', { name: 'Now playing' })
    await sheet.getByRole('button', { name: /^Sound:/ }).click()
    const popup = sheet.getByRole('dialog', { name: 'Sound' })
    await expect(popup).toBeVisible()
    const box = (await popup.boundingBox())!
    expect(box.x).toBeCloseTo(8, 0)
    expect(box.width).toBeCloseTo(390 - 16, 0)
    // Escape closes the popup, not the full-screen player.
    await page.keyboard.press('Escape')
    await expect(popup).toBeHidden()
    await expect(sheet).toBeVisible()
  })
})
