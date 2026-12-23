import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import ffmpeg from 'ffmpeg-static'
import { parseBuffer } from 'music-metadata'
import { setPermission, setRequestResult } from './helpers/fs-stubs'
import { FIXTURE_LIBRARY } from './helpers/opfs'
import { addFixtureLibrary, nav, nowPlaying, player, readTable, slowDown, songList } from './helpers/setup'

const OUT_DIR = join(import.meta.dirname, '..', 'test-results', 'tags')

const editor = (page: Page) => page.getByRole('dialog', { name: 'Edit tags' })
const field = (page: Page, label: string) => editor(page).getByLabel(label, { exact: true })

/** Clicks "Edit tags" in the song's "More options" menu. */
async function clickEditTags(page: Page, title: string) {
  await songList(page).getByRole('button', { name: `More options for ${title}` }).click()
  await page.getByRole('menu', { name: `Options for ${title}` }).getByRole('menuitem', { name: 'Edit tags' }).click()
}

async function openEditor(page: Page, title: string) {
  await clickEditTags(page, title)
  await expect(field(page, 'Title')).toHaveValue(title)
}

/** A file's bytes as they are now in the "My Music" OPFS folder. */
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

/** MD5 of the audio stream's packets — identical if and only if the audio data wasn't touched. */
function audioPacketsMd5(bytes: Buffer, name: string): string {
  mkdirSync(OUT_DIR, { recursive: true })
  const file = join(OUT_DIR, `${test.info().testId}-${name}`)
  writeFileSync(file, bytes)
  return execFileSync(ffmpeg!, ['-v', 'error', '-i', file, '-map', '0:a', '-c', 'copy', '-f', 'md5', '-']).toString().trim()
}

async function tagsOf(bytes: Buffer, path: string) {
  const { common, format } = await parseBuffer(bytes, { path }, { duration: true })
  return {
    title: common.title,
    artist: common.artist,
    album: common.album,
    albumArtist: common.albumartist,
    track: common.track.no,
    disc: common.disk.no,
    year: common.year,
    genre: common.genre?.[0],
    comment: common.comment?.[0]?.text,
    replayGain: common.replaygain_track_gain?.dB,
    covers: common.picture?.length ?? 0,
    duration: format.duration,
  }
}

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
  await nav(page).getByRole('button', { name: 'Songs' }).click()
})

test.describe('REQ-TAG-001: edit a song’s tags', () => {
  test('shows the file’s tags, saves them to the file, and updates every view without a rescan', async ({ page }) => {
    // In favorites and a playlist first: both must keep the song.
    await songList(page).getByRole('button', { name: 'Favorite Sunrise' }).click()
    await songList(page).getByRole('button', { name: 'More options for Sunrise' }).click()
    await page.getByRole('menuitem', { name: 'Add to playlist' }).click()
    await page.getByRole('menuitem', { name: 'New playlist…' }).click()
    await page.getByRole('dialog', { name: 'New playlist' }).getByLabel('Name').fill('Mornings')
    await page.getByRole('button', { name: 'Create' }).click()

    await openEditor(page, 'Sunrise')
    await expect(field(page, 'Artist')).toHaveValue('The Test Tones')
    await expect(field(page, 'Album')).toHaveValue('First Light')
    await expect(field(page, 'Album artist')).toHaveValue('The Test Tones')
    await expect(field(page, 'Track')).toHaveValue('1')
    await expect(field(page, 'Disc')).toHaveValue('1')
    await expect(field(page, 'Year')).toHaveValue('2021')
    await expect(field(page, 'Genre')).toHaveValue('Electronic')

    await field(page, 'Title').fill('Bình minh 夜明け')
    await field(page, 'Album').fill('Second Light')
    await field(page, 'Track').fill('7')
    await field(page, 'Year').fill('')
    await editor(page).getByRole('button', { name: 'Save' }).click()
    await expect(editor(page)).toHaveCount(0)
    await expect(page.getByText('Saved tags of “Bình minh 夜明け”.')).toBeVisible()

    // The Songs list, albums and artists update at once.
    const row = songList(page).getByRole('listitem').filter({ hasText: 'Bình minh 夜明け' })
    await expect(row).toContainText('Second Light')
    await expect(songList(page).getByRole('listitem').filter({ hasText: /^Sunrise/ })).toHaveCount(0)
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await expect(page.getByRole('list', { name: 'Albums' })).toContainText('Second Light')

    // The file holds the new tags; the rest of it is untouched.
    const path = 'The Test Tones/First Light/01 - Sunrise.mp3'
    const original = readFileSync(join(FIXTURE_LIBRARY, path))
    const edited = await readOpfsFile(page, path)
    const [before, after] = [await tagsOf(original, path), await tagsOf(edited, path)]
    expect(after).toMatchObject({
      title: 'Bình minh 夜明け',
      album: 'Second Light',
      track: 7,
      year: undefined,
      artist: before.artist,
      albumArtist: before.albumArtist,
      disc: before.disc,
      genre: before.genre,
      replayGain: before.replayGain,
      covers: 1,
    })
    expect(after.duration).toBeCloseTo(before.duration!, 2)
    expect(audioPacketsMd5(edited, 'edited.mp3')).toBe(audioPacketsMd5(original, 'original.mp3'))

    // The index is updated too: a reload shows the new tags, and the song is still a favorite and in the playlist.
    await expect.poll(async () => (await readTable<{ title: string }>(page, 'songs')).map((s) => s.title)).toContain(
      'Bình minh 夜明け',
    )
    await page.reload()
    await nav(page).getByRole('button', { name: 'Favorites' }).click()
    await expect(page.getByRole('list', { name: 'Favorite songs' })).toContainText('Bình minh 夜明け')
    await nav(page).getByRole('button', { name: 'Playlists' }).click()
    await page.getByRole('button', { name: /Mornings/ }).click()
    await expect(page.getByRole('main')).toContainText('Bình minh 夜明け')
  })

  test('updates the player bar, and the song keeps playing', async ({ page }) => {
    await slowDown(page)
    await songList(page).getByRole('button', { name: 'Play Noon' }).click()
    await expect(nowPlaying(page)).toHaveText('Noon')
    await openEditor(page, 'Noon')
    await field(page, 'Title').fill('High Noon')
    await editor(page).getByRole('button', { name: 'Save' }).click()
    await expect(nowPlaying(page)).toHaveText('High Noon')
    await expect(player(page).getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  })

  test('rejects invalid numbers, and Cancel discards changes', async ({ page }) => {
    await openEditor(page, 'Morning')
    await field(page, 'Title').fill('Changed')
    await field(page, 'Track').fill('two')
    await editor(page).getByRole('button', { name: 'Save' }).click()
    await expect(editor(page).getByRole('alert')).toHaveText('Track must be a whole number from 1 to 9999, or empty.')
    await expect(field(page, 'Track')).toHaveAttribute('aria-invalid', 'true')

    await editor(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(editor(page)).toHaveCount(0)
    await expect(songList(page)).toContainText('Morning')
    await expect(songList(page)).not.toContainText('Changed')
    const path = 'The Test Tones/First Light/02 - Morning.m4a'
    expect((await readOpfsFile(page, path)).equals(readFileSync(join(FIXTURE_LIBRARY, path)))).toBe(true)
  })

  test('asks for permission to change files, and writes nothing when it is refused', async ({ page }) => {
    await setRequestResult(page, 'denied')
    await openEditor(page, 'Noon')
    await field(page, 'Title').fill('Changed')
    await editor(page).getByRole('button', { name: 'Save' }).click()
    await expect(editor(page).getByRole('alert')).toHaveText(
      'Local Tune needs permission to change files in “My Music” to save tags. Nothing was changed.',
    )
    const path = 'The Test Tones/First Light/03 - Noon.flac'
    expect((await readOpfsFile(page, path)).equals(readFileSync(join(FIXTURE_LIBRARY, path)))).toBe(true)

    // Granted on the next try.
    await setRequestResult(page, 'granted')
    await editor(page).getByRole('button', { name: 'Save' }).click()
    await expect(editor(page)).toHaveCount(0)
    await expect(songList(page)).toContainText('Changed')
  })

  test('closes with the × button or a click outside, without saving', async ({ page }) => {
    await openEditor(page, 'Noon')
    await field(page, 'Title').fill('Changed')
    await editor(page).getByRole('button', { name: 'Close', exact: true }).click()
    await expect(editor(page)).toHaveCount(0)

    await openEditor(page, 'Noon')
    await field(page, 'Title').fill('Changed')
    // Pressing in a field and letting go outside the dialog (e.g. selecting text) doesn't close it.
    const box = (await field(page, 'Title').boundingBox())!
    await page.mouse.move(box.x + 5, box.y + 5)
    await page.mouse.down()
    await page.mouse.move(5, 5)
    await page.mouse.up()
    await expect(editor(page)).toBeVisible()
    await page.mouse.click(5, 5)
    await expect(editor(page)).toHaveCount(0)
    await expect(songList(page)).not.toContainText('Changed')
  })

  test('asks for access to a folder without it before opening', async ({ page }) => {
    await setPermission(page, 'My Music', 'prompt')
    await page.reload()
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await setRequestResult(page, 'denied')
    await clickEditTags(page, 'Noon')
    await expect(page.getByText('“Noon” is in a folder Local Tune needs access to.')).toBeVisible()
    await expect(editor(page)).toHaveCount(0)

    await setRequestResult(page, 'granted')
    await openEditor(page, 'Noon')
  })
})

test.describe('REQ-TAG-002: safe write-back of tags', () => {
  for (const path of ['The Test Tones/First Light/02 - Morning.m4a', 'The Test Tones/First Light/03 - Noon.flac']) {
    test(`writes ${path.slice(path.lastIndexOf('.') + 1)} tags without touching the audio or other tags`, async ({ page }) => {
      const title = path.endsWith('.m4a') ? 'Morning' : 'Noon'
      await openEditor(page, title)
      await field(page, 'Title').fill(`${title} — Đã sửa`)
      await field(page, 'Album artist').fill('')
      await field(page, 'Disc').fill('2')
      await field(page, 'Genre').fill('Jazz')
      await editor(page).getByRole('button', { name: 'Save' }).click()
      await expect(editor(page)).toHaveCount(0)

      const original = readFileSync(join(FIXTURE_LIBRARY, path))
      const edited = await readOpfsFile(page, path)
      const [before, after] = [await tagsOf(original, path), await tagsOf(edited, path)]
      expect(after).toMatchObject({
        title: `${title} — Đã sửa`,
        albumArtist: undefined,
        disc: 2,
        genre: 'Jazz',
        artist: before.artist,
        album: before.album,
        track: before.track,
        year: before.year,
        comment: 'Keep this comment',
        replayGain: before.replayGain,
        covers: before.covers,
      })
      expect(after.duration).toBeCloseTo(before.duration!, 2)
      const ext = path.slice(path.lastIndexOf('.'))
      expect(audioPacketsMd5(edited, `edited${ext}`)).toBe(audioPacketsMd5(original, `original${ext}`))
    })
  }

  test('shows WAV tags read-only and explains why', async ({ page }) => {
    await openEditor(page, 'Dusk')
    await expect(editor(page)).toContainText("WAV tags can't be edited here")
    await expect(field(page, 'Title')).toBeDisabled()
    await expect(editor(page).getByRole('button', { name: 'Save' })).toHaveCount(0)
    await editor(page).locator('.dialog-buttons').getByRole('button', { name: 'Close' }).click()
    await expect(editor(page)).toHaveCount(0)
  })
})

test.describe('REQ-TAG-003: edit a song’s cover art', () => {
  /** A 1×1 PNG, different from the fixtures' cover. */
  const NEW_COVER = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  )
  const FIXTURE_COVER = readFileSync(join(import.meta.dirname, '..', 'tests', 'fixtures', 'cover.png'))
  const coverInput = (page: Page) => editor(page).getByLabel('Cover image file')
  const pictureOf = async (bytes: Buffer, path: string) => (await parseBuffer(bytes, { path })).common.picture
  const coverIds = async (page: Page) => (await readTable<{ id: string }>(page, 'covers')).map((c) => c.id)
  const songCoverId = async (page: Page, title: string) =>
    (await readTable<{ title: string; coverId?: string }>(page, 'songs')).find((s) => s.title === title)?.coverId

  async function save(page: Page) {
    await editor(page).getByRole('button', { name: 'Save' }).click()
    await expect(editor(page)).toHaveCount(0)
  }

  test('replaces the mp3 cover in the file and the library, keeping the old one while other songs use it', async ({ page }) => {
    const [oldCover] = await coverIds(page)
    await openEditor(page, 'Sunrise')
    await expect(editor(page).getByRole('img', { name: 'Cover art' })).toBeVisible()
    await coverInput(page).setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: NEW_COVER })
    await expect(editor(page).getByRole('img', { name: 'Cover art' })).toHaveAttribute('src', /^blob:/)
    await field(page, 'Genre').fill('Ambient')
    await save(page)

    const path = 'The Test Tones/First Light/01 - Sunrise.mp3'
    const original = readFileSync(join(FIXTURE_LIBRARY, path))
    const edited = await readOpfsFile(page, path)
    const pictures = await pictureOf(edited, path)
    expect(pictures).toHaveLength(1)
    expect(Buffer.from(pictures![0]!.data).equals(NEW_COVER)).toBe(true)
    expect(pictures![0]!.format).toBe('image/png')
    const [before, after] = [await tagsOf(original, path), await tagsOf(edited, path)]
    expect(after).toMatchObject({ ...before, genre: 'Ambient', comment: 'Keep this comment', duration: after.duration })
    expect(audioPacketsMd5(edited, 'edited.mp3')).toBe(audioPacketsMd5(original, 'original.mp3'))

    // The song has the new cover; Morning and Noon still use the old one, so it stays in the cache.
    await expect.poll(() => songCoverId(page, 'Sunrise')).not.toBe(oldCover)
    expect(await songCoverId(page, 'Morning')).toBe(oldCover)
    expect((await coverIds(page)).sort()).toEqual([oldCover, await songCoverId(page, 'Sunrise')].sort())
  })

  test('removes the cover from m4a, flac and mp3 files, and drops it from the cache with its last song', async ({ page }) => {
    for (const [title, path] of [
      ['Morning', 'The Test Tones/First Light/02 - Morning.m4a'],
      ['Noon', 'The Test Tones/First Light/03 - Noon.flac'],
      ['Sunrise', 'The Test Tones/First Light/01 - Sunrise.mp3'],
    ] as const) {
      await openEditor(page, title)
      await editor(page).getByRole('button', { name: 'Remove cover' }).click()
      await expect(editor(page).getByRole('img', { name: 'No cover art' })).toBeVisible()
      await expect(editor(page).getByRole('button', { name: 'Add cover' })).toBeVisible()
      await save(page)

      const original = readFileSync(join(FIXTURE_LIBRARY, path))
      const edited = await readOpfsFile(page, path)
      const [before, after] = [await tagsOf(original, path), await tagsOf(edited, path)]
      expect(after).toMatchObject({ ...before, covers: 0, comment: 'Keep this comment', duration: after.duration })
      const ext = path.slice(path.lastIndexOf('.'))
      expect(audioPacketsMd5(edited, `edited${ext}`)).toBe(audioPacketsMd5(original, `original${ext}`))
      await expect.poll(() => songCoverId(page, title)).toBeUndefined()
    }
    expect(await coverIds(page)).toEqual([])
  })

  test('adds a cover to a file without one, and it shows in the player bar', async ({ page }) => {
    // Two untagged files share this title (from the file name): use the first row's.
    const row = songList(page).getByRole('listitem').filter({ hasText: 'no tags at all' }).first()
    await row.getByRole('button', { name: 'Play no tags at all' }).click()
    await expect(player(page).locator('.now-playing .cover img')).toHaveCount(0)
    await row.getByRole('button', { name: 'More options for no tags at all' }).click()
    await page.getByRole('menuitem', { name: 'Edit tags' }).click()
    await expect(editor(page).getByRole('img', { name: 'No cover art' })).toBeVisible()
    await coverInput(page).setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: FIXTURE_COVER })
    await save(page)
    await expect(player(page).locator('.now-playing .cover img')).toHaveCount(1)
  })

  test('rejects images that are too large or not JPEG/PNG, and Cancel discards a picked cover', async ({ page }) => {
    const path = 'The Test Tones/First Light/03 - Noon.flac'
    await openEditor(page, 'Noon')
    await coverInput(page).setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not an image') })
    await expect(editor(page).getByRole('alert')).toHaveText('That file isn’t a JPEG or PNG image.')
    const big = Buffer.alloc(5 * 1024 * 1024 + 1)
    NEW_COVER.copy(big)
    await coverInput(page).setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: big })
    await expect(editor(page).getByRole('alert')).toHaveText('The image is larger than 5 MB. Choose a smaller one.')
    const broken = NEW_COVER.subarray(0, 20) // a PNG signature, then nothing decodable
    await coverInput(page).setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: broken })
    await expect(editor(page).getByRole('alert')).toHaveText('That image can’t be read. Choose another JPEG or PNG.')

    await coverInput(page).setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: NEW_COVER })
    await expect(editor(page).getByRole('alert')).toHaveCount(0)
    await editor(page).getByRole('button', { name: 'Remove cover' }).click()
    await editor(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(editor(page)).toHaveCount(0)
    expect((await readOpfsFile(page, path)).equals(readFileSync(join(FIXTURE_LIBRARY, path)))).toBe(true)
  })

  test('shows a WAV file’s cover read-only', async ({ page }) => {
    await openEditor(page, 'Dusk')
    await expect(editor(page).getByRole('img', { name: 'No cover art' })).toBeVisible()
    await expect(editor(page).getByRole('button', { name: /cover/ })).toHaveCount(0)
  })
})

test.describe('REQ-TAG-004: batch-edit tags for several songs', () => {
  const NEW_COVER = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  )
  const ALBUM = 'The Test Tones/First Light'
  const FILES = { Sunrise: `${ALBUM}/01 - Sunrise.mp3`, Morning: `${ALBUM}/02 - Morning.m4a`, Noon: `${ALBUM}/03 - Noon.flac` }
  const batchEditor = (page: Page) => page.getByRole('dialog', { name: /^Edit tags of \d+ songs$/ })
  const batchField = (page: Page, label: string) => batchEditor(page).getByLabel(label, { exact: true })

  async function selectAndEdit(page: Page, titles: string[]) {
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    for (const title of titles) await songList(page).getByRole('checkbox', { name: `Select ${title}` }).click()
    await page.getByRole('toolbar', { name: 'Selected songs' }).getByRole('button', { name: 'Edit tags' }).click()
    await expect(batchEditor(page).getByRole('form', { name: 'Tags' })).toBeVisible()
  }

  test('writes the changed fields into every selected song, keeping the rest of each file', async ({ page }) => {
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    const editTags = page.getByRole('toolbar', { name: 'Selected songs' }).getByRole('button', { name: 'Edit tags' })
    // REQ-LIB-010: shown, disabled, before a song is selected; one song opens the one-song editor.
    await expect(editTags).toBeDisabled()
    await songList(page).getByRole('checkbox', { name: 'Select Sunrise' }).click()
    await editTags.click()
    await expect(editor(page)).toBeVisible()
    await expect(editor(page).getByLabel('Title', { exact: true })).toHaveValue('Sunrise')
    await editor(page).getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('button', { name: 'Done' }).click()

    await selectAndEdit(page, ['Sunrise', 'Morning', 'Noon'])
    await expect(batchEditor(page)).toHaveAccessibleName('Edit tags of 3 songs')
    await expect(batchEditor(page).getByLabel('Title', { exact: true })).toHaveCount(0)
    await expect(batchEditor(page).getByLabel('Track', { exact: true })).toHaveCount(0)
    await expect(batchField(page, 'Artist')).toHaveValue('The Test Tones')
    await expect(batchField(page, 'Album')).toHaveValue('First Light')
    await expect(batchField(page, 'Year')).toHaveValue('2021')
    await expect(batchEditor(page).getByRole('img', { name: 'Cover art' })).toBeVisible()

    await batchField(page, 'Album').fill('Second Light')
    await batchField(page, 'Genre').fill('Jazz')
    await batchField(page, 'Album artist').fill('')
    await batchEditor(page).getByRole('button', { name: 'Save' }).click()
    await expect(batchEditor(page)).toHaveCount(0)
    await expect(page.getByText('Saved tags of 3 songs.')).toBeVisible()

    for (const [title, path] of Object.entries(FILES)) {
      const original = readFileSync(join(FIXTURE_LIBRARY, path))
      const edited = await readOpfsFile(page, path)
      const [before, after] = [await tagsOf(original, path), await tagsOf(edited, path)]
      expect(after).toEqual({
        ...before,
        title,
        album: 'Second Light',
        genre: 'Jazz',
        albumArtist: undefined,
        comment: 'Keep this comment',
        duration: after.duration,
      })
      expect(after.duration).toBeCloseTo(before.duration!, 2)
      const ext = path.slice(path.lastIndexOf('.'))
      expect(audioPacketsMd5(edited, `edited${ext}`)).toBe(audioPacketsMd5(original, `original${ext}`))
    }
    await expect(songList(page).getByRole('listitem').filter({ hasText: 'Second Light' })).toHaveCount(3)
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await expect(page.getByRole('list', { name: 'Albums' })).toContainText('Second Light')
  })

  test('shows "Multiple values" for fields the songs differ in, and leaves those fields alone', async ({ page }) => {
    await selectAndEdit(page, ['Sunrise', 'Mùa thu Hà Nội'])
    await expect(batchField(page, 'Artist')).toHaveValue('')
    await expect(batchField(page, 'Artist')).toHaveAttribute('placeholder', 'Multiple values')
    await expect(batchField(page, 'Year')).toHaveAttribute('placeholder', 'Multiple values')
    await expect(batchEditor(page).getByRole('img', { name: 'Multiple covers' })).toBeVisible()

    await batchField(page, 'Year').fill('1999')
    await batchEditor(page).getByRole('button', { name: 'Save' }).click()
    await expect(batchEditor(page)).toHaveCount(0)

    const sunrise = await tagsOf(await readOpfsFile(page, FILES.Sunrise), FILES.Sunrise)
    const muaThu = await tagsOf(await readOpfsFile(page, 'Unicode/mua-thu.mp3'), 'Unicode/mua-thu.mp3')
    expect(sunrise).toMatchObject({ artist: 'The Test Tones', year: 1999, covers: 1 })
    expect(muaThu).toMatchObject({ artist: '山田 花子', year: 1999, covers: 0 })
  })

  test('sets one cover on a whole album from its page, skipping the WAV song', async ({ page }) => {
    await nav(page).getByRole('button', { name: 'Albums' }).click()
    await page.getByRole('list', { name: 'Albums' }).getByRole('button', { name: 'First Light', exact: true }).click()
    await page.getByRole('button', { name: 'Edit album tags' }).click()
    await expect(batchEditor(page)).toHaveAccessibleName('Edit tags of 4 songs')
    await expect(batchEditor(page)).toContainText("1 WAV song can't be edited here and will be skipped.")
    // Dusk (WAV) has no cover, but only the songs that will be edited count.
    await expect(batchEditor(page).getByRole('img', { name: 'Cover art' })).toBeVisible()
    await batchEditor(page).getByLabel('Cover image file').setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: NEW_COVER })
    await batchEditor(page).getByRole('button', { name: 'Save' }).click()
    await expect(batchEditor(page)).toHaveCount(0)
    await expect(page.getByText('Saved tags of 3 songs. 1 WAV song was skipped.')).toBeVisible()

    for (const path of Object.values(FILES)) {
      const pictures = (await parseBuffer(await readOpfsFile(page, path), { path })).common.picture
      expect(pictures).toHaveLength(1)
      expect(Buffer.from(pictures![0]!.data).equals(NEW_COVER)).toBe(true)
    }
    const dusk = `${ALBUM}/04 - Dusk.wav`
    expect((await readOpfsFile(page, dusk)).equals(readFileSync(join(FIXTURE_LIBRARY, dusk)))).toBe(true)
    // The new cover is cached once; the old one went with its last song.
    await expect.poll(async () => (await readTable(page, 'covers')).length).toBe(1)
    const songs = await readTable<{ title: string; coverId?: string }>(page, 'songs')
    expect(new Set(songs.filter((s) => s.title in FILES).map((s) => s.coverId)).size).toBe(1)
  })

  test('writes nothing when permission to change files is refused', async ({ page }) => {
    await setRequestResult(page, 'denied')
    await selectAndEdit(page, ['Sunrise', 'Noon'])
    await batchField(page, 'Genre').fill('Jazz')
    await batchEditor(page).getByRole('button', { name: 'Save' }).click()
    await expect(batchEditor(page).getByRole('alert')).toHaveText(
      'Local Tune needs permission to change files in these songs’ folders to save tags. Nothing was changed.',
    )
    for (const path of [FILES.Sunrise, FILES.Noon]) {
      expect((await readOpfsFile(page, path)).equals(readFileSync(join(FIXTURE_LIBRARY, path)))).toBe(true)
    }
  })

  test('saves the other songs when one fails, and says which one and why', async ({ page }) => {
    await selectAndEdit(page, ['Sunrise', 'Morning', 'Noon'])
    // The file disappears after the editor read it.
    await page.evaluate(async (path) => {
      const parts = path.split('/')
      const name = parts.pop()!
      let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('My Music')
      for (const part of parts) dir = await dir.getDirectoryHandle(part)
      await dir.removeEntry(name)
    }, FILES.Morning)
    await batchField(page, 'Genre').fill('Jazz')
    await batchEditor(page).getByRole('button', { name: 'Save' }).click()
    await expect(batchEditor(page).getByRole('alert')).toHaveText("Saved tags of 2 songs. 1 song couldn't be saved.")
    await expect(batchEditor(page).getByRole('list', { name: 'Songs not saved' })).toHaveText('Morning: the file was moved or deleted')
    await batchEditor(page).locator('.dialog-buttons').getByRole('button', { name: 'Close' }).click()
    await expect(batchEditor(page)).toHaveCount(0)
    expect((await tagsOf(await readOpfsFile(page, FILES.Noon), FILES.Noon)).genre).toBe('Jazz')
  })
})
