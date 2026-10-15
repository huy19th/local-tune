import { parseBlob } from 'music-metadata'
import type { AudioFormat, CoverRecord, LocalTuneDb, SongRecord } from '../../db/schema'
import { deleteSongs, songIdPrefix } from './cleanup'
import { UNKNOWN_ALBUM, UNKNOWN_ARTIST } from './grouping'

const FORMAT_BY_EXTENSION: Record<string, AudioFormat> = {
  '.mp3': 'mp3',
  '.m4a': 'm4a',
  '.wav': 'wav',
  '.flac': 'flac',
}

/** Folders never scanned: hidden folders (".git", ".Trash") and Windows system folders. */
const SKIPPED_FOLDERS = new Set(['$recycle.bin', 'system volume information'])

/**
 * @requirement REQ-LIB-001
 * @see docs/srs/02-library.md
 */
export function audioFormatOf(fileName: string): AudioFormat | null {
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0) return null
  return FORMAT_BY_EXTENSION[fileName.slice(dot).toLowerCase()] ?? null
}

export function isSkippedFolder(name: string): boolean {
  return name.startsWith('.') || SKIPPED_FOLDERS.has(name.toLowerCase())
}

/** Stable song identity: source + relative path (REQ-LIB-001). */
export function songId(sourceId: string, relPath: string): string {
  return `${songIdPrefix(sourceId)}${relPath}`
}

export interface AudioFileEntry {
  relPath: string
  handle: FileSystemFileHandle
  format: AudioFormat
}

/**
 * Yields every supported audio file under `dir`, recursively. Folders that can't be read are logged,
 * added to `unreadable` (as their path prefix; "" is `dir` itself) and skipped.
 *
 * @requirement REQ-LIB-001
 * @see docs/srs/02-library.md
 */
export async function* walkAudioFiles(
  dir: FileSystemDirectoryHandle,
  log: (message: string, err?: unknown) => void,
  unreadable: string[] = [],
  prefix = '',
): AsyncGenerator<AudioFileEntry> {
  const entries: [string, FileSystemDirectoryHandle | FileSystemFileHandle][] = []
  try {
    for await (const entry of dir.entries()) entries.push(entry)
  } catch (err) {
    log(`Could not read folder "${prefix || dir.name}"`, err)
    unreadable.push(prefix)
    return
  }
  // Sorted, so scans are deterministic and progress follows the folder tree.
  entries.sort(([a], [b]) => a.localeCompare(b))
  for (const [name, handle] of entries) {
    if (handle.kind === 'directory') {
      if (!isSkippedFolder(name)) yield* walkAudioFiles(handle, log, unreadable, `${prefix}${name}/`)
      continue
    }
    const format = audioFormatOf(name)
    if (format) yield { relPath: `${prefix}${name}`, handle, format }
  }
}

export function titleFromFileName(relPath: string): string {
  const name = relPath.slice(relPath.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

/** Album grouping key: album + album artist (or artist), ignoring case and surrounding spaces. */
export function albumKeyOf(album: string, albumArtist: string | undefined, artist: string): string {
  return `${album.trim().toLowerCase()}\u0000${(albumArtist ?? artist).trim().toLowerCase()}`
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

const clean = (value: string | undefined) => (value?.trim() ? value.trim() : undefined)

/**
 * Parses one audio file into a song record (and its cover, if any). Throws if the file isn't valid audio.
 *
 * @requirement REQ-LIB-002
 * @see docs/srs/02-library.md
 */
export async function readSong(
  file: File,
  entry: { sourceId: string; relPath: string; format: AudioFormat; addedAt: number },
): Promise<{ song: SongRecord; cover?: CoverRecord }> {
  const { common, format } = await parseBlob(file)
  // Browsers give files a MIME type from their extension, and music-metadata trusts it: a junk ".mp3"
  // "parses" as MPEG without error but with no audio stream. Treat that as unreadable.
  if (!format.codec && !format.duration) throw new Error('No audio stream found')

  let cover: CoverRecord | undefined
  const picture = common.picture?.[0]
  if (picture?.data.length) {
    const id = await sha256Hex(picture.data)
    cover = { id, mime: picture.format, blob: new Blob([picture.data as Uint8Array<ArrayBuffer>], { type: picture.format }) }
  }

  const artist = clean(common.artist) ?? UNKNOWN_ARTIST
  const artists = (common.artists ?? []).map(clean).filter((a) => a !== undefined)
  const album = clean(common.album) ?? UNKNOWN_ALBUM
  const albumArtist = clean(common.albumartist)
  const song: SongRecord = {
    id: songId(entry.sourceId, entry.relPath),
    sourceId: entry.sourceId,
    relPath: entry.relPath,
    format: entry.format,
    size: file.size,
    lastModified: file.lastModified,
    title: clean(common.title) ?? titleFromFileName(entry.relPath),
    artist,
    ...(artists.length > 1 && { artists }),
    album,
    albumArtist,
    albumKey: albumKeyOf(album, albumArtist, artist),
    track: common.track.no ?? undefined,
    disc: common.disk.no ?? undefined,
    year: common.year,
    genre: clean(common.genre?.[0]),
    duration: format.duration,
    coverId: cover?.id,
    addedAt: entry.addedAt,
  }
  return { song, cover }
}

export interface ScanProgress {
  /** Supported audio files looked at so far. */
  filesSeen: number
  /** Files indexed as songs (new, updated or unchanged). */
  songsFound: number
  /** Files that couldn't be read or parsed. */
  skipped: number
}

/** What a finished scan changed in the index (REQ-SRC-005). */
export interface ScanResult extends ScanProgress {
  /** New files indexed. */
  added: number
  /** Files parsed again because their size or last-modified time changed. */
  updated: number
  /** Songs removed because their file is gone. */
  removed: number
  /** The source already had songs in the index before this scan. */
  rescan: boolean
}

export interface ScanOptions {
  db: LocalTuneDb
  sourceId: string
  handle: FileSystemDirectoryHandle
  now: () => number
  onProgress?: (progress: ScanProgress) => void
  log?: (message: string, err?: unknown) => void
  /** Songs written to IndexedDB per transaction. */
  batchSize?: number
}

/**
 * Scans a music source and writes its songs to the library index. Files whose size and last-modified
 * time haven't changed since the last scan are not parsed again. Songs whose file is gone are removed,
 * except under folders that couldn't be read this time; throws if the source folder itself can't be read.
 *
 * @requirement REQ-LIB-001
 * @requirement REQ-LIB-002
 * @requirement REQ-LIB-003
 * @requirement REQ-SRC-005
 * @see docs/srs/02-library.md
 * @see docs/srs/01-source.md
 */
export async function scanSource(options: ScanOptions): Promise<ScanResult> {
  const { db, sourceId, handle, now, onProgress, batchSize = 50 } = options
  const log = options.log ?? ((message, err) => console.warn(message, err))

  const known = new Map<string, Pick<SongRecord, 'relPath' | 'size' | 'lastModified' | 'addedAt' | 'coverId'>>()
  await db.songs
    .where('sourceId')
    .equals(sourceId)
    .each(({ id, relPath, size, lastModified, addedAt, coverId }) =>
      known.set(id, { relPath, size, lastModified, addedAt, coverId }),
    )

  const progress: ScanProgress = { filesSeen: 0, songsFound: 0, skipped: 0 }
  let added = 0
  let updated = 0
  /** Every file found, readable or not: only songs whose file is missing get removed. */
  const seen = new Set<string>()
  const unreadable: string[] = []
  /** Covers of changed songs, which may have lost their last song. */
  const replacedCovers = new Set<string>()
  let songs: SongRecord[] = []
  let covers = new Map<string, CoverRecord>()
  const coversWritten = new Set<string>()

  const flush = async () => {
    if (songs.length === 0) return
    const [songBatch, coverBatch] = [songs, [...covers.values()]]
    songs = []
    covers = new Map()
    await db.transaction('rw', db.songs, db.covers, async () => {
      await db.covers.bulkPut(coverBatch)
      await db.songs.bulkPut(songBatch)
    })
  }

  for await (const entry of walkAudioFiles(handle, log, unreadable)) {
    progress.filesSeen++
    const id = songId(sourceId, entry.relPath)
    seen.add(id)
    try {
      const file = await entry.handle.getFile()
      const previous = known.get(id)
      if (previous && previous.size === file.size && previous.lastModified === file.lastModified) {
        progress.songsFound++
      } else {
        const { song, cover } = await readSong(file, { sourceId, ...entry, addedAt: previous?.addedAt ?? now() })
        if (cover && !coversWritten.has(cover.id)) {
          covers.set(cover.id, cover)
          coversWritten.add(cover.id)
        }
        songs.push(song)
        progress.songsFound++
        if (previous) updated++
        else added++
        if (previous?.coverId && previous.coverId !== song.coverId) replacedCovers.add(previous.coverId)
      }
    } catch (err) {
      progress.skipped++
      log(`Skipped "${entry.relPath}"`, err)
    }
    if (songs.length >= batchSize) await flush()
    if (progress.filesSeen % 20 === 0) onProgress?.({ ...progress })
  }
  await flush()
  // The folder is gone or unreadable: say so rather than treat every song as deleted.
  if (unreadable.includes('')) throw new Error("couldn't read the folder")

  const gone = [...known]
    .filter(([id, { relPath }]) => !seen.has(id) && !unreadable.some((folder) => relPath.startsWith(folder)))
    .map(([id]) => id)
  await deleteSongs(db, gone, replacedCovers)

  // Marks the source as fully scanned; sources without this are scanned again on startup.
  await db.sources.update(sourceId, { lastScanAt: now() })
  onProgress?.({ ...progress })
  return { ...progress, added, updated, removed: gone.length, rescan: known.size > 0 }
}
