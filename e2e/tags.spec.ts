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
    await editor(page).getByRole('button', { name: 'Close' }).click()
    await expect(editor(page)).toHaveCount(0)
  })
})
