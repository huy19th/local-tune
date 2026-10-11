// Generates the audio test fixtures in tests/fixtures/library and checks them with music-metadata.
// Usage: npm run fixtures
//
// The generated files are committed, so this only needs re-running when the fixture set changes.

import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ffmpeg from 'ffmpeg-static'
import { parseFile } from 'music-metadata'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'tests', 'fixtures')
const library = join(root, 'library')
const coverPath = join(root, 'cover.png')

const ALBUM = {
  album: 'First Light',
  artist: 'The Test Tones',
  album_artist: 'The Test Tones',
  date: '2021',
  genre: 'Electronic',
  // Tags the tag editor doesn't show; REQ-TAG-002 requires keeping them.
  comment: 'Keep this comment',
}
const REPLAYGAIN = { REPLAYGAIN_TRACK_GAIN: '-6.50 dB' }

/** Every fixture: relative path, tags (null = strip all tags), and whether to embed the cover. */
const FIXTURES = [
  { path: 'The Test Tones/First Light/01 - Sunrise.mp3', tags: { ...ALBUM, ...REPLAYGAIN, title: 'Sunrise', track: '1/4', disc: '1/1' }, cover: true },
  { path: 'The Test Tones/First Light/02 - Morning.m4a', tags: { ...ALBUM, title: 'Morning', track: '2/4', disc: '1/1' }, cover: true },
  { path: 'The Test Tones/First Light/03 - Noon.flac', tags: { ...ALBUM, ...REPLAYGAIN, title: 'Noon', track: '3/4', disc: '1/1' }, cover: true },
  { path: 'The Test Tones/First Light/04 - Dusk.wav', tags: { ...ALBUM, title: 'Dusk', track: '4' }, cover: false },
  { path: 'Unicode/mua-thu.mp3', tags: { title: 'Mùa thu Hà Nội', artist: '山田 花子', album: 'Tuyển tập', date: '2019' }, cover: false },
  { path: 'Unicode/夜の歌.flac', tags: { title: '夜の歌', artist: 'Nguyễn Văn Ánh', album: '夜' }, cover: false },
  { path: 'Untagged/no tags at all.flac', tags: null, cover: false },
  { path: 'Untagged/no tags at all.m4a', tags: null, cover: false },
  { path: 'LOUD.MP3', tags: { title: 'Upper Case Extension', artist: 'The Test Tones' }, cover: false },
]

const CODEC_ARGS = {
  '.mp3': ['-c:a', 'libmp3lame', '-b:a', '32k', '-id3v2_version', '3'],
  '.m4a': ['-c:a', 'aac', '-b:a', '32k'],
  '.flac': ['-c:a', 'flac'],
  '.wav': ['-c:a', 'pcm_s16le'],
}

function run(args) {
  execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' })
}

function extOf(path) {
  return path.slice(path.lastIndexOf('.')).toLowerCase()
}

function makeFixture({ path, tags, cover }) {
  const out = join(library, path)
  mkdirSync(dirname(out), { recursive: true })
  const ext = extOf(path)

  const args = ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1:sample_rate=22050']
  if (cover) args.push('-i', coverPath)
  args.push('-map', '0:a')
  if (cover) args.push('-map', '1:v', '-c:v', 'copy', '-disposition:v', 'attached_pic')
  args.push('-ac', '1', ...CODEC_ARGS[ext])
  if (cover && ext === '.mp3') args.push('-metadata:s:v', 'title=Album cover', '-metadata:s:v', 'comment=Cover (front)')

  // Strip ffmpeg's own "encoder" tag so untagged files really have no tags.
  args.push('-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact')
  for (const [key, value] of Object.entries(tags ?? {})) args.push('-metadata', `${key}=${value}`)
  args.push(out)
  run(args)
}

async function main() {
  rmSync(library, { recursive: true, force: true })
  mkdirSync(library, { recursive: true })

  if (!existsSync(coverPath)) {
    run(['-f', 'lavfi', '-i', 'color=c=0x3b5bdb:s=64x64', '-frames:v', '1', coverPath])
  }

  for (const fixture of FIXTURES) makeFixture(fixture)

  // Files the scanner must skip without error (REQ-LIB-001).
  mkdirSync(join(library, 'Junk'), { recursive: true })
  const garbage = Buffer.alloc(4096)
  for (let i = 0; i < garbage.length; i++) garbage[i] = (i * 7919) % 251
  writeFileSync(join(library, 'Junk', 'corrupt.mp3'), garbage)
  writeFileSync(join(library, 'Junk', 'notes.txt'), 'Not an audio file.\n')

  // Read every fixture back and record what a parser sees, for scanner tests later.
  const expected = {}
  for (const { path, cover } of FIXTURES) {
    const { common, format } = await parseFile(join(library, path), { duration: true })
    expected[path] = {
      title: common.title ?? null,
      artist: common.artist ?? null,
      album: common.album ?? null,
      albumArtist: common.albumartist ?? null,
      track: common.track.no,
      disc: common.disk.no,
      year: common.year ?? null,
      genre: common.genre?.[0] ?? null,
      comment: common.comment?.[0]?.text ?? null,
      replayGainTrackGain: common.replaygain_track_gain?.dB ?? null,
      hasCover: (common.picture?.length ?? 0) > 0,
      duration: format.duration ? Math.round(format.duration * 10) / 10 : null,
    }
    if (cover && !expected[path].hasCover) throw new Error(`${path}: cover was not embedded`)
  }
  writeFileSync(join(root, 'expected.json'), JSON.stringify(expected, null, 2) + '\n')
  console.table(expected)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
