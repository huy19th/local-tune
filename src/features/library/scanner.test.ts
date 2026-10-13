// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDb, type LocalTuneDb } from '../../db/schema'
import { albumKeyOf, audioFormatOf, isSkippedFolder, scanSource, titleFromFileName } from './scanner'

const FIXTURES = join(import.meta.dirname, '..', '..', '..', 'tests', 'fixtures')
const expected: Record<string, Record<string, unknown>> = JSON.parse(readFileSync(join(FIXTURES, 'expected.json'), 'utf8'))

type FakeEntry = FileSystemDirectoryHandle | FileSystemFileHandle

/** A read-only directory handle over a real folder on disk. */
function diskFolder(path: string, name = path.split(/[\\/]/).pop()!): FileSystemDirectoryHandle {
  return {
    kind: 'directory',
    name,
    async *entries() {
      for (const child of readdirSync(path)) {
        const full = join(path, child)
        yield [child, statSync(full).isDirectory() ? diskFolder(full, child) : diskFile(full, child)] as [string, FakeEntry]
      }
    },
  } as unknown as FileSystemDirectoryHandle
}

// Like browsers, give files a MIME type from their extension — music-metadata trusts it.
const MIME: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', flac: 'audio/flac', wav: 'audio/wav', txt: 'text/plain' }

function diskFile(path: string, name: string, lastModified?: () => number): FileSystemFileHandle {
  return {
    kind: 'file',
    name,
    getFile: async () =>
      new File([readFileSync(path)], name, {
        type: MIME[name.split('.').pop()!.toLowerCase()] ?? '',
        // Browsers report whole milliseconds; Node's File would keep the fraction.
        lastModified: lastModified?.() ?? Math.trunc(statSync(path).mtimeMs),
      }),
  } as unknown as FileSystemFileHandle
}

/** An in-memory folder: a tree of names, where leaves are file handles. */
function memoryFolder(name: string, children: Record<string, FakeEntry>): FileSystemDirectoryHandle {
  return {
    kind: 'directory',
    name,
    async *entries() {
      for (const entry of Object.entries(children)) yield entry
    },
  } as unknown as FileSystemDirectoryHandle
}

const LIBRARY = join(FIXTURES, 'library')
const fixture = (relPath: string) => join(LIBRARY, ...relPath.split('/'))

let db: LocalTuneDb
let dbCount = 0
beforeEach(() => {
  db = createDb(`scanner-test-${++dbCount}`)
})
afterEach(async () => {
  await db.delete()
})

const quiet = () => {}

describe('REQ-LIB-001: detect supported audio files', () => {
  it('recognises the four formats, ignoring case', () => {
    expect(['a.mp3', 'b.M4A', 'c.wav', 'd.FLAC', 'LOUD.MP3'].map(audioFormatOf)).toEqual(['mp3', 'm4a', 'wav', 'flac', 'mp3'])
    expect(['notes.txt', 'cover.jpg', 'song.ogg', 'mp3', '.mp3', 'song.mp3.bak'].map(audioFormatOf)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
    ])
  })

  it('skips hidden and system folders', () => {
    expect(['.git', '.Trash', '$RECYCLE.BIN', 'System Volume Information'].every(isSkippedFolder)).toBe(true)
    expect(['Jazz', 'My.Music', 'Music'].some(isSkippedFolder)).toBe(false)
  })

  it('scans all subfolders, skips unreadable files, and ignores other files', async () => {
    const log = vi.fn()
    const result = await scanSource({ db, sourceId: 'src', handle: diskFolder(LIBRARY), now: () => 1, log })

    // 10 audio-named files: 9 valid + Junk/corrupt.mp3. notes.txt is not looked at.
    expect(result).toMatchObject({ filesSeen: 10, songsFound: 9, skipped: 1 })
    expect(log).toHaveBeenCalledWith('Skipped "Junk/corrupt.mp3"', expect.any(Error))
    expect((await db.songs.toArray()).map((s) => s.relPath).sort()).toEqual(Object.keys(expected).sort())
  })

  it('uses source ID + relative path as the song ID', async () => {
    await scanSource({ db, sourceId: 'src-1', handle: diskFolder(LIBRARY), now: () => 1, log: quiet })
    const song = await db.songs.get('src-1:The Test Tones/First Light/01 - Sunrise.mp3')
    expect(song).toMatchObject({ sourceId: 'src-1', relPath: 'The Test Tones/First Light/01 - Sunrise.mp3' })
  })

  it('does not scan hidden folders', async () => {
    const song = diskFile(fixture('LOUD.MP3'), 'LOUD.MP3')
    const handle = memoryFolder('Music', { 'a.mp3': song, '.hidden': memoryFolder('.hidden', { 'b.mp3': song }) })
    await scanSource({ db, sourceId: 's', handle, now: () => 1, log: quiet })
    expect((await db.songs.toArray()).map((s) => s.relPath)).toEqual(['a.mp3'])
  })

  it('logs a folder it cannot read and carries on', async () => {
    const broken = {
      kind: 'directory',
      name: 'Locked',
      // eslint-disable-next-line require-yield
      async *entries() {
        throw new DOMException('Permission denied', 'NotAllowedError')
      },
    } as unknown as FileSystemDirectoryHandle
    const handle = memoryFolder('Music', { Locked: broken, 'a.mp3': diskFile(fixture('LOUD.MP3'), 'LOUD.MP3') })
    const log = vi.fn()
    const result = await scanSource({ db, sourceId: 's', handle, now: () => 1, log })
    expect(result.songsFound).toBe(1)
    expect(log).toHaveBeenCalledWith('Could not read folder "Locked/"', expect.any(DOMException))
  })
})

describe('REQ-LIB-002: read song metadata', () => {
  beforeEach(async () => {
    await scanSource({ db, sourceId: 's', handle: diskFolder(LIBRARY), now: () => 1, log: quiet })
  })

  it('reads the tags of every format to match the fixture manifest', async () => {
    for (const [relPath, e] of Object.entries(expected)) {
      const song = (await db.songs.get(`s:${relPath}`))!
      expect(song.title, relPath).toBe(e.title ?? titleFromFileName(relPath))
      expect(song.artist, relPath).toBe(e.artist ?? 'Unknown Artist')
      expect(song.album, relPath).toBe(e.album ?? 'Unknown Album')
      expect(song.albumArtist ?? null, relPath).toBe(e.albumArtist)
      expect(song.track ?? null, relPath).toBe(e.track)
      expect(song.disc ?? null, relPath).toBe(e.disc)
      expect(song.year ?? null, relPath).toBe(e.year)
      expect(song.genre ?? null, relPath).toBe(e.genre)
      expect(Boolean(song.coverId), relPath).toBe(e.hasCover)
      expect(song.duration, relPath).toBeCloseTo(e.duration as number, 0)
    }
  })

  it('falls back to the file name, "Unknown Artist" and "Unknown Album" for untagged files', async () => {
    expect(await db.songs.get('s:Untagged/no tags at all.flac')).toMatchObject({
      title: 'no tags at all',
      artist: 'Unknown Artist',
      album: 'Unknown Album',
    })
  })

  it('keeps Vietnamese and Japanese text intact', async () => {
    expect(await db.songs.get('s:Unicode/mua-thu.mp3')).toMatchObject({ title: 'Mùa thu Hà Nội', artist: '山田 花子', album: 'Tuyển tập' })
    expect(await db.songs.get('s:Unicode/夜の歌.flac')).toMatchObject({ title: '夜の歌', artist: 'Nguyễn Văn Ánh' })
  })

  it('records format, size and last-modified time', async () => {
    const path = 'The Test Tones/First Light/03 - Noon.flac'
    expect(await db.songs.get(`s:${path}`)).toMatchObject({
      format: 'flac',
      size: statSync(fixture(path)).size,
      lastModified: Math.trunc(statSync(fixture(path)).mtimeMs),
    })
  })

  it('groups the album by album + album artist', async () => {
    const album = await db.songs.where('albumKey').equals(albumKeyOf('First Light', 'The Test Tones', '')).toArray()
    // The WAV has no album artist tag, so it falls back to its artist — the same name here.
    expect(album.map((s) => s.track).sort()).toEqual([1, 2, 3, 4])
  })
})

describe('REQ-LIB-003: cache the library index', () => {
  it('stores each cover image once', async () => {
    await scanSource({ db, sourceId: 's', handle: diskFolder(LIBRARY), now: () => 1, log: quiet })
    const withCover = (await db.songs.toArray()).filter((s) => s.coverId)
    expect(withCover).toHaveLength(3)
    expect(new Set(withCover.map((s) => s.coverId)).size).toBe(1)
    expect(await db.covers.count()).toBe(1)
    const cover = (await db.covers.toArray())[0]!
    expect(cover.mime).toBe('image/png')
    expect(cover.blob.size).toBe(statSync(join(FIXTURES, 'cover.png')).size)
  })

  it('does not parse unchanged files again, and keeps when they were added', async () => {
    const handle = diskFolder(LIBRARY)
    await scanSource({ db, sourceId: 's', handle, now: () => 1, log: quiet })
    await db.songs.update('s:LOUD.MP3', { title: 'Edited in the index' })

    const result = await scanSource({ db, sourceId: 's', handle, now: () => 2, log: quiet })
    expect(result.songsFound).toBe(9)
    expect(await db.songs.get('s:LOUD.MP3')).toMatchObject({ title: 'Edited in the index', addedAt: 1 })
  })

  it('parses a file again when it changed on disk', async () => {
    let mtime = 1000
    const handle = memoryFolder('Music', { 'LOUD.MP3': diskFile(fixture('LOUD.MP3'), 'LOUD.MP3', () => mtime) })
    await scanSource({ db, sourceId: 's', handle, now: () => 1, log: quiet })
    await db.songs.update('s:LOUD.MP3', { title: 'Stale' })

    mtime = 2000
    await scanSource({ db, sourceId: 's', handle, now: () => 2, log: quiet })
    expect(await db.songs.get('s:LOUD.MP3')).toMatchObject({ title: 'Upper Case Extension', lastModified: 2000, addedAt: 1 })
  })

  it('records when the source was last fully scanned', async () => {
    await db.sources.add({ id: 's', name: 'library', handle: {} as FileSystemDirectoryHandle, order: 0, addedAt: 1 })
    await scanSource({ db, sourceId: 's', handle: diskFolder(LIBRARY), now: () => 42, log: quiet })
    expect((await db.sources.get('s'))?.lastScanAt).toBe(42)
  })

  it('writes in batches and reports progress', async () => {
    const onProgress = vi.fn()
    await scanSource({ db, sourceId: 's', handle: diskFolder(LIBRARY), now: () => 1, log: quiet, batchSize: 2, onProgress })
    expect(await db.songs.count()).toBe(9)
    expect(onProgress).toHaveBeenLastCalledWith({ filesSeen: 10, songsFound: 9, skipped: 1 })
  })
})

describe('REQ-SRC-005: rescan a music source', () => {
  const SUNRISE = 'The Test Tones/First Light/01 - Sunrise.mp3' // has the shared cover
  const LOUD = 'LOUD.MP3' // no cover

  /** A file handle whose file on disk and last-modified time the test can change. */
  function swappableFile(path: string, mtime: number) {
    const file = { path, mtime }
    const handle = {
      kind: 'file',
      name: 'swappable',
      getFile: () => diskFile(fixture(file.path), file.path.split('/').pop()!, () => file.mtime).getFile(),
    } as unknown as FileSystemFileHandle
    return { file, handle }
  }

  it('adds new files, updates changed ones and removes deleted ones', async () => {
    const changing = swappableFile(LOUD, 1000)
    const children: Record<string, FakeEntry> = {
      'keep.mp3': diskFile(fixture(LOUD), 'keep.mp3', () => 1000),
      'change.mp3': changing.handle,
      'delete.mp3': diskFile(fixture(LOUD), 'delete.mp3', () => 1000),
    }
    const handle = memoryFolder('Music', children)
    const first = await scanSource({ db, sourceId: 's', handle, now: () => 1, log: quiet })
    expect(first).toMatchObject({ added: 3, updated: 0, removed: 0, rescan: false })

    delete children['delete.mp3']
    children['new.mp3'] = diskFile(fixture(LOUD), 'new.mp3', () => 1000)
    changing.file.path = 'Unicode/mua-thu.mp3'
    changing.file.mtime = 2000
    const result = await scanSource({ db, sourceId: 's', handle, now: () => 2, log: quiet })

    expect(result).toEqual({ filesSeen: 3, songsFound: 3, skipped: 0, added: 1, updated: 1, removed: 1, rescan: true })
    const songs = await db.songs.orderBy('id').toArray()
    expect(songs.map((s) => [s.relPath, s.addedAt])).toEqual([
      ['change.mp3', 1], // updated songs keep their ID and when they were added
      ['keep.mp3', 1],
      ['new.mp3', 2],
    ])
    expect(songs[0]!.title).toBe('Mùa thu Hà Nội')
  })

  it('reports no changes when nothing changed', async () => {
    const handle = diskFolder(LIBRARY)
    await scanSource({ db, sourceId: 's', handle, now: () => 1, log: quiet })
    const result = await scanSource({ db, sourceId: 's', handle, now: () => 2, log: quiet })
    expect(result).toMatchObject({ added: 0, updated: 0, removed: 0, rescan: true, songsFound: 9 })
  })

  it('keeps songs from a subfolder that could not be read this time', async () => {
    const song = diskFile(fixture(LOUD), 'a.mp3')
    const readable = memoryFolder('Sub', { 'b.mp3': song })
    const children: Record<string, FakeEntry> = { 'a.mp3': song, Sub: readable }
    const handle = memoryFolder('Music', children)
    await scanSource({ db, sourceId: 's', handle, now: () => 1, log: quiet })

    children.Sub = {
      kind: 'directory',
      name: 'Sub',
      // eslint-disable-next-line require-yield
      async *entries() {
        throw new DOMException('Locked', 'NotAllowedError')
      },
    } as unknown as FileSystemDirectoryHandle
    const result = await scanSource({ db, sourceId: 's', handle, now: () => 2, log: quiet })
    expect(result.removed).toBe(0)
    expect(await db.songs.count()).toBe(2)
  })

  it('fails without removing anything when the folder itself cannot be read', async () => {
    await db.sources.add({ id: 's', name: 'Music', handle: {} as FileSystemDirectoryHandle, order: 0, addedAt: 1 })
    await scanSource({ db, sourceId: 's', handle: diskFolder(LIBRARY), now: () => 1, log: quiet })
    const gone = {
      kind: 'directory',
      name: 'Music',
      // eslint-disable-next-line require-yield
      async *entries() {
        throw new DOMException('Folder is gone', 'NotFoundError')
      },
    } as unknown as FileSystemDirectoryHandle
    await expect(scanSource({ db, sourceId: 's', handle: gone, now: () => 2, log: quiet })).rejects.toThrow(
      "couldn't read the folder",
    )
    expect(await db.songs.count()).toBe(9)
    expect((await db.sources.get('s'))?.lastScanAt).toBe(1)
  })

  it('deletes covers no song uses any more, and keeps shared ones', async () => {
    const changing = swappableFile(SUNRISE, 1000)
    const children: Record<string, FakeEntry> = {
      'a.mp3': diskFile(fixture(SUNRISE), 'a.mp3', () => 1000),
      'b.mp3': changing.handle,
    }
    const handle = memoryFolder('Music', children)
    await scanSource({ db, sourceId: 's', handle, now: () => 1, log: quiet })
    expect(await db.covers.count()).toBe(1)

    // One of the two songs with the cover is deleted: the cover stays for the other.
    delete children['a.mp3']
    await scanSource({ db, sourceId: 's', handle, now: () => 2, log: quiet })
    expect(await db.covers.count()).toBe(1)

    // The last song with the cover changes to a file without one: the cover goes.
    changing.file.path = LOUD
    changing.file.mtime = 2000
    await scanSource({ db, sourceId: 's', handle, now: () => 3, log: quiet })
    expect(await db.songs.count()).toBe(1)
    expect(await db.covers.count()).toBe(0)
  })

  it('does not touch songs of other sources', async () => {
    const song = diskFile(fixture(LOUD), 'a.mp3')
    await scanSource({ db, sourceId: 'other', handle: memoryFolder('Other', { 'a.mp3': song }), now: () => 1, log: quiet })
    await scanSource({ db, sourceId: 's', handle: memoryFolder('Music', { 'a.mp3': song }), now: () => 1, log: quiet })
    await scanSource({ db, sourceId: 's', handle: memoryFolder('Music', {}), now: () => 2, log: quiet })
    expect((await db.songs.toArray()).map((s) => s.id)).toEqual(['other:a.mp3'])
  })
})
