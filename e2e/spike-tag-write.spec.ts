// Spike S2: can taglib-wasm safely write tags in the browser, for every supported format?
// Writes the fields the tag editor will expose (REQ-TAG-001), then checks REQ-TAG-002:
// new values are read back, untouched tags and cover art are kept, and audio packets are unchanged.
import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import ffmpeg from 'ffmpeg-static'
import { parseBuffer } from 'music-metadata'
import { FIXTURE_LIBRARY } from './helpers/opfs'

const OUT_DIR = join(import.meta.dirname, '..', 'test-results', 'spike-s2')

const CASES = [
  'The Test Tones/First Light/01 - Sunrise.mp3',
  'The Test Tones/First Light/02 - Morning.m4a',
  'The Test Tones/First Light/03 - Noon.flac',
  'The Test Tones/First Light/04 - Dusk.wav',
  'Untagged/no tags at all.flac',
  'Untagged/no tags at all.m4a',
]

const EDIT = {
  title: 'Edited — Đã sửa 編集',
  artist: 'New Artist',
  album: 'New Album',
  albumArtist: 'New Album Artist',
  track: 7,
  discNumber: 2,
  year: 1999,
  genre: 'Jazz',
}

/** MD5 of the audio stream's packets — identical if and only if the audio data wasn't touched. */
function audioPacketsMd5(file: string): string {
  return execFileSync(ffmpeg!, ['-v', 'error', '-i', file, '-map', '0:a', '-c', 'copy', '-f', 'md5', '-'])
    .toString()
    .trim()
}

async function summarise(bytes: Uint8Array, path: string) {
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

test.describe('Spike S2: tag writing with taglib-wasm', () => {
  test.beforeAll(() => mkdirSync(OUT_DIR, { recursive: true }))

  for (const path of CASES) {
    test(path, async ({ page }) => {
      await page.goto('/spikes/tag-write.html')
      await page.waitForFunction(() => window.spikeReady)

      const original = readFileSync(join(FIXTURE_LIBRARY, path))
      const editedBase64 = await page.evaluate(
        async ({ base64, tags }) => {
          const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
          const out = await window.spikeApplyTags(bytes, tags)
          let binary = ''
          for (const b of out) binary += String.fromCharCode(b)
          return btoa(binary)
        },
        { base64: original.toString('base64'), tags: EDIT },
      )
      const edited = Buffer.from(editedBase64, 'base64')

      const name = path.replaceAll('/', '__')
      writeFileSync(join(OUT_DIR, `original__${name}`), original)
      writeFileSync(join(OUT_DIR, `edited__${name}`), edited)

      const before = await summarise(original, path)
      const after = await summarise(edited, path)
      test.info().annotations.push({ type: 'before', description: JSON.stringify(before) })
      test.info().annotations.push({ type: 'after', description: JSON.stringify(after) })

      // New values are written.
      expect.soft(after.title).toBe(EDIT.title)
      expect.soft(after.artist).toBe(EDIT.artist)
      expect.soft(after.album).toBe(EDIT.album)
      expect.soft(after.albumArtist, 'albumArtist').toBe(EDIT.albumArtist)
      expect.soft(after.track).toBe(EDIT.track)
      expect.soft(after.disc, 'disc').toBe(EDIT.discNumber)
      expect.soft(after.year).toBe(EDIT.year)
      expect.soft(after.genre).toBe(EDIT.genre)

      // Untouched tags and cover art are kept.
      // Compared with the fixture value: music-metadata doesn't read ffmpeg's mp3 comment (a TXXX:comment
      // frame) as a comment, but taglib copies it into a standard COMM frame, so `before` is misleading.
      const fixtureComment = path.startsWith('The Test Tones/') ? 'Keep this comment' : undefined
      expect.soft(after.comment, 'comment kept').toBe(fixtureComment)
      expect.soft(after.replayGain, 'ReplayGain kept').toBe(before.replayGain)
      expect.soft(after.covers, 'cover kept').toBe(before.covers)

      // Audio is unchanged.
      expect.soft(after.duration).toBeCloseTo(before.duration!, 2)
      expect
        .soft(audioPacketsMd5(join(OUT_DIR, `edited__${name}`)), 'audio packets unchanged')
        .toBe(audioPacketsMd5(join(OUT_DIR, `original__${name}`)))
    })
  }
})
