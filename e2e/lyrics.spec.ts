import { expect, test, type Page } from '@playwright/test'
import { parseBuffer } from 'music-metadata'
import { addFixtureLibrary, nav, nowPlaying, player, slowDown, songList } from './helpers/setup'

/** REQ-LYR-001 to REQ-LYR-003: the lyrics panel and the Lyrics field of the tag editor. */

const panel = (page: Page) => page.getByRole('complementary', { name: 'Lyrics' })
const lyricsButton = (page: Page) => player(page).getByRole('button', { name: 'Lyrics', exact: true })
const editor = (page: Page) => page.getByRole('dialog', { name: 'Edit tags' })

/** Writes a text file into the "My Music" OPFS folder. */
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

async function readOpfsFile(page: Page, relPath: string): Promise<Buffer> {
  const base64 = await page.evaluate(async (relPath) => {
    const parts = relPath.split('/')
    const name = parts.pop()!
    let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('My Music')
    for (const part of parts) dir = await dir.getDirectoryHandle(part)
    const bytes = new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer())
    let binary = ''
    for (const b of bytes) binary += String.fromCharCode(b)
    return btoa(binary)
  }, relPath)
  return Buffer.from(base64, 'base64')
}

async function play(page: Page, title: string) {
  await nav(page).getByRole('button', { name: 'Songs' }).click()
  await slowDown(page)
  await songList(page).getByRole('button', { name: `Play ${title}` }).click()
  await expect(nowPlaying(page)).toHaveText(title)
}

const currentTime = (page: Page) => page.evaluate(() => document.querySelector('audio')!.currentTime)

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
})

test.describe('REQ-LYR-001: show a song’s lyrics', () => {
  test('the Lyrics button opens a panel that says when a song has none, and offers to add them', async ({ page }) => {
    await play(page, 'Noon')
    await expect(panel(page)).toBeHidden()
    await lyricsButton(page).click()
    await expect(lyricsButton(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(panel(page)).toContainText('No lyrics found')
    await panel(page).getByRole('button', { name: 'Add lyrics' }).click()
    await expect(editor(page).getByLabel('Lyrics', { exact: true })).toBeVisible()
    await editor(page).getByRole('button', { name: 'Cancel' }).click()

    // Remembered: still open after a reload.
    await page.reload()
    await expect(panel(page)).toBeVisible()
    await panel(page).getByRole('button', { name: 'Close lyrics' }).click()
    await expect(panel(page)).toBeHidden()
    await expect(lyricsButton(page)).toHaveAttribute('aria-pressed', 'false')
  })

  test('plain lyrics from a .lrc file next to the song are shown as text, and follow the next song', async ({ page }) => {
    await writeOpfsText(page, 'The Test Tones/First Light/03 - NOON.lrc', 'First plain line\n\nSecond plain line\n')
    await play(page, 'Noon')
    await lyricsButton(page).click()
    await expect(panel(page).getByTestId('lyrics-plain')).toContainText('First plain line')
    await expect(panel(page).getByTestId('lyrics-plain')).toContainText('Second plain line')

    await player(page).getByRole('button', { name: 'Next' }).click()
    await expect(nowPlaying(page)).not.toHaveText('Noon')
    await expect(panel(page)).toContainText('No lyrics found')
  })

  test('the queue and the lyrics panel take turns', async ({ page }) => {
    await play(page, 'Noon')
    await lyricsButton(page).click()
    await player(page).getByRole('button', { name: 'Queue' }).click()
    await expect(panel(page)).toBeHidden()
    await lyricsButton(page).click()
    await expect(page.getByRole('complementary', { name: 'Queue' })).toBeHidden()
  })
})

test.describe('REQ-LYR-002: highlight the current line', () => {
  test('highlights the line being sung, and seeks to a clicked line', async ({ page }) => {
    // Sunrise is 1.1 s long, played at 0.1x by slowDown(): ~11 s.
    await writeOpfsText(page, 'The Test Tones/First Light/01 - Sunrise.lrc', '[ar:The Test Tones]\n[00:00.00]Zero\n[00:00.40]Four\n[00:00.80]Eight\n')
    await play(page, 'Sunrise')
    await lyricsButton(page).click()
    const lines = panel(page).getByTestId('lyrics-timed').getByRole('listitem')
    await expect(lines).toHaveText(['Zero', 'Four', 'Eight'])
    await expect(lines.nth(0)).toHaveAttribute('aria-current', 'true')
    await expect(lines.nth(1)).toHaveAttribute('aria-current', 'true', { timeout: 10_000 })

    await lines.nth(2).getByRole('button').click()
    await expect.poll(() => currentTime(page)).toBeGreaterThanOrEqual(0.8)
    await expect(lines.nth(2)).toHaveAttribute('aria-current', 'true')

    // Paused, a seek still moves the highlight.
    await player(page).getByRole('button', { name: 'Pause' }).click()
    await lines.nth(0).getByRole('button').click()
    await expect(lines.nth(0)).toHaveAttribute('aria-current', 'true')
  })
})

test.describe('REQ-LYR-003: edit a song’s lyrics', () => {
  for (const [title, path] of [
    ['Sunrise', 'The Test Tones/First Light/01 - Sunrise.mp3'],
    ['Morning', 'The Test Tones/First Light/02 - Morning.m4a'],
    ['Noon', 'The Test Tones/First Light/03 - Noon.flac'],
  ] as const) {
    test(`pasted LRC is saved into the lyrics tag of ${path.slice(path.lastIndexOf('.'))} files and shown timed`, async ({ page }) => {
      await play(page, title)
      await lyricsButton(page).click()
      await expect(panel(page)).toContainText('No lyrics found')
      await panel(page).getByRole('button', { name: 'Add lyrics' }).click()

      const lyrics = editor(page).getByLabel('Lyrics', { exact: true })
      await lyrics.fill('[00:00.00]Hello\n[00:00.50]World')
      await expect(editor(page)).toContainText('Timed lyrics: 2 lines')
      const lrclib = editor(page).getByRole('link', { name: 'LRCLIB' })
      await expect(lrclib).toHaveAttribute('href', `https://lrclib.net/search/${encodeURIComponent(`The Test Tones ${title}`)}`)
      await expect(lrclib).toHaveAttribute('target', '_blank')
      await expect(editor(page).getByRole('link', { name: 'SpotScribe' })).toHaveAttribute('href', 'https://spotscribe.io/spotify-transcript-generator')

      const before = await currentTime(page)
      await editor(page).getByRole('button', { name: 'Save' }).click()
      await expect(editor(page)).toBeHidden()
      await expect(panel(page).getByTestId('lyrics-timed').getByRole('listitem')).toHaveText(['Hello', 'World'])
      // REQ-TAG-002: the song being played let go of its file for the write, and carried on from where it was.
      await expect(player(page).getByRole('alert')).toHaveCount(0)
      await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
      await expect.poll(() => page.evaluate(() => !document.querySelector('audio')!.paused)).toBe(true)
      expect(await currentTime(page)).toBeGreaterThanOrEqual(before)

      const { native, common } = await parseBuffer(await readOpfsFile(page, path), { path })
      const raw = Object.values(native).flat().find((t) => ['USLT', 'LYRICS', '©lyr'].includes(t.id))?.value
      expect(typeof raw === 'string' ? raw : (raw as { text: string }).text).toBe('[00:00.00]Hello\n[00:00.50]World')
      expect(common.title).toBe(title) // other tags kept

      // Emptying the field removes the lyrics.
      await panel(page).getByRole('button', { name: 'Close lyrics' }).click()
      await songList(page).getByRole('button', { name: `More options for ${title}` }).click()
      await page.getByRole('menuitem', { name: 'Edit tags' }).click()
      await expect(lyrics).toHaveValue('[00:00.00]Hello\n[00:00.50]World')
      await lyrics.fill('')
      await editor(page).getByRole('button', { name: 'Save' }).click()
      await expect(editor(page)).toBeHidden()
      const after = await parseBuffer(await readOpfsFile(page, path), { path })
      expect(after.common.lyrics ?? []).toHaveLength(0)
    })
  }

  test('plain text is recognised as plain lyrics', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await songList(page).getByRole('button', { name: 'More options for Noon' }).click()
    await page.getByRole('menuitem', { name: 'Edit tags' }).click()
    await editor(page).getByLabel('Lyrics', { exact: true }).fill('Just words')
    await expect(editor(page)).toContainText('Plain lyrics (no timestamps)')
  })
})
