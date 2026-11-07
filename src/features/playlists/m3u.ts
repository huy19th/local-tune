import type { PlaylistRecord, SongRecord } from '../../db/schema'
import { fileNameOf } from '../song-list/availability'
import { nameProblem } from './store'

// Reading and writing extended m3u playlists (REQ-PL-004, REQ-PL-005). Pure functions, no browser APIs.

/** A song ID's path inside its music folder: `${sourceId}:${relPath}` minus the source (REQ-LIB-001). */
export function relPathOf(songId: string): string {
  return songId.slice(songId.indexOf(':') + 1)
}

/** Keeps a tag value on one line, so it can't break the file's line structure. */
const oneLine = (text: string) => text.replace(/[\r\n]+/g, ' ').trim()

/**
 * The `.m3u8` text of a playlist: `#EXTM3U`, then an `#EXTINF` line and a path line per song, in playlist
 * order. Paths are the songs' paths inside the music folder with `/` separators. Songs no longer in the
 * library keep their last known path, with `-1` seconds and their file name as the title.
 *
 * @requirement REQ-PL-004
 * @see docs/srs/05-playlists.md
 */
export function playlistToM3u(songIds: readonly string[], songById: ReadonlyMap<string, SongRecord>): string {
  const lines = ['#EXTM3U']
  for (const id of songIds) {
    const song = songById.get(id)
    if (song) {
      const seconds = song.duration === undefined ? -1 : Math.round(song.duration)
      lines.push(`#EXTINF:${seconds},${oneLine(song.artist)} - ${oneLine(song.title)}`, song.relPath)
    } else {
      lines.push(`#EXTINF:-1,${oneLine(fileNameOf(id))}`, relPathOf(id))
    }
  }
  return lines.join('\n') + '\n'
}

/** Characters Windows and macOS don't allow in file names. */
// eslint-disable-next-line no-control-regex -- control characters are among them
const UNSAFE_FILE_NAME = /[\\/:*?"<>|\u0000-\u001f]/g

/**
 * The suggested file name for an exported playlist: `{playlist name}.m3u8`.
 *
 * @requirement REQ-PL-004
 * @see docs/srs/05-playlists.md
 */
export function exportFileName(playlistName: string): string {
  const safe = playlistName.replace(UNSAFE_FILE_NAME, '_').trim()
  return `${safe || 'Playlist'}.m3u8`
}

/**
 * Decodes an m3u file. `.m3u8` is UTF-8; `.m3u` is UTF-8 when it is valid UTF-8, otherwise Windows-1252
 * (what Windows players write). A byte order mark is dropped.
 *
 * @requirement REQ-PL-005
 * @see docs/srs/05-playlists.md
 */
export function decodeM3u(bytes: ArrayBuffer | Uint8Array, fileName: string): string {
  if (/\.m3u8$/i.test(fileName)) return new TextDecoder('utf-8').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return decodeWindows1252(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
  }
}

/**
 * Windows-1252's characters for bytes 0x80–0x9F (the rest is Latin-1). Decoded by hand: some TextDecoder
 * implementations (Node's, for one) treat `windows-1252` as plain Latin-1 and turn € into a control character.
 * Bytes Windows-1252 leaves undefined keep their Latin-1 meaning, as browsers do.
 */
const CP1252_HIGH = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008DŽ\u008F\u0090‘’“”•–—˜™š›œ\u009DžŸ'

function decodeWindows1252(bytes: Uint8Array): string {
  let text = ''
  for (const byte of bytes) text += byte >= 0x80 && byte <= 0x9f ? CP1252_HIGH[byte - 0x80] : String.fromCharCode(byte)
  return text
}

/**
 * The entries of an m3u file: every line that isn't empty or a `#` comment / directive, trimmed.
 *
 * @requirement REQ-PL-005
 * @see docs/srs/05-playlists.md
 */
export function m3uEntries(text: string): string[] {
  return text
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
}

/** A URL scheme such as `http://` — at least two letters, so a drive letter (`C:\`) isn't one. */
const URL_SCHEME = /^([a-z][a-z0-9+.-]+):/i

/**
 * Splits an entry into its path parts, ready for matching: `/` and `\` both separate, `.` parts are dropped
 * and `..` removes the part before it. `file:` URLs are unescaped. Web URLs (`http://`, `https://`) and other
 * non-file URLs aren't supported and give null, as does an entry without a file name.
 *
 * @requirement REQ-PL-005
 * @see docs/srs/05-playlists.md
 */
export function entryPathParts(entry: string): string[] | null {
  let path = entry.trim()
  const scheme = URL_SCHEME.exec(path)?.[1]?.toLowerCase()
  if (scheme === 'file') {
    // file:///C:/Music/a%20b.mp3, file://server/share/a.mp3, file:/home/me/a.mp3
    path = path.slice('file:'.length).replace(/[?#].*$/, '')
    try {
      path = decodeURIComponent(path)
    } catch {
      // Malformed escapes: match the text as it is.
    }
  } else if (scheme !== undefined && path.slice(scheme.length + 1).startsWith('//')) {
    return null // http://, https://, ftp://… — not a file the app can find.
  }
  const parts: string[] = []
  for (const part of path.split(/[\\/]+/)) {
    if (part === '' || part === '.') continue
    if (part === '..') parts.pop()
    else parts.push(part)
  }
  return parts.length ? parts : null
}

/** Path parts compared without case (and with one Unicode form, as macOS writes decomposed names). */
const key = (part: string) => part.normalize('NFC').toLowerCase()

export interface MatchCandidate {
  id: string
  relPath: string
}

const codeUnitOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const pathCollator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })
/** Alphabetical path order ("track 2" before "track 10"), then exact text and song ID, so it never ties. */
const alphabetical = (a: MatchCandidate, b: MatchCandidate) =>
  pathCollator.compare(a.relPath, b.relPath) || codeUnitOrder(a.relPath, b.relPath) || codeUnitOrder(a.id, b.id)

/**
 * Finds the library song for an m3u entry's path parts: the song whose path ends with the most of the entry's
 * trailing parts, at least the file name, compared without case. On a tie, the path first in alphabetical
 * order wins (then the song ID, so the result never depends on the library's order).
 *
 * @requirement REQ-PL-005
 * @see docs/srs/05-playlists.md
 */
export function createSongMatcher(songs: readonly MatchCandidate[]): (parts: readonly string[]) => string | null {
  const byFileName = new Map<string, { id: string; relPath: string; parts: string[] }[]>()
  for (const song of songs) {
    const parts = song.relPath.split('/').map(key)
    const fileName = parts.at(-1)!
    const list = byFileName.get(fileName)
    const candidate = { id: song.id, relPath: song.relPath, parts }
    if (list) list.push(candidate)
    else byFileName.set(fileName, [candidate])
  }

  return (entryParts) => {
    const wanted = entryParts.map(key)
    const candidates = byFileName.get(wanted.at(-1) ?? '')
    if (!candidates) return null
    let best: { id: string; relPath: string } | null = null
    let bestScore = 0
    for (const candidate of candidates) {
      let score = 1
      while (
        score < wanted.length &&
        score < candidate.parts.length &&
        wanted[wanted.length - 1 - score] === candidate.parts[candidate.parts.length - 1 - score]
      ) {
        score++
      }
      if (!best || score > bestScore || (score === bestScore && alphabetical(candidate, best) < 0)) {
        best = candidate
        bestScore = score
      }
    }
    return best?.id ?? null
  }
}

export interface M3uImport {
  /** The matched songs, in the file's order, each once (REQ-PL-002). */
  songIds: string[]
  /** Path entries in the file. */
  total: number
  /** Entries matched with a library song (repeats included). */
  found: number
  /** Matched entries left out because their song was already earlier in the file. */
  repeats: number
}

/**
 * Matches every entry of an m3u file's text with the library's songs.
 *
 * @requirement REQ-PL-005
 * @see docs/srs/05-playlists.md
 */
export function matchM3u(text: string, songs: readonly MatchCandidate[]): M3uImport {
  const entries = m3uEntries(text)
  const match = createSongMatcher(songs)
  const songIds: string[] = []
  const seen = new Set<string>()
  let found = 0
  for (const entry of entries) {
    const parts = entryPathParts(entry)
    const id = parts && match(parts)
    if (!id) continue
    found++
    if (seen.has(id)) continue
    seen.add(id)
    songIds.push(id)
  }
  return { songIds, total: entries.length, found, repeats: found - songIds.length }
}

/** An imported file's name without its extension — the new playlist's name before collisions. */
export function playlistNameFromFile(fileName: string): string {
  const name = fileName.replace(/\.m3u8?$/i, '').trim()
  return name || 'Imported playlist'
}

/**
 * A name no other playlist uses: `name`, or `name (2)`, `name (3)`… (compared like `nameProblem()`).
 *
 * @requirement REQ-PL-005
 * @see docs/srs/05-playlists.md
 */
export function uniquePlaylistName(name: string, playlists: readonly PlaylistRecord[]): string {
  const base = name.trim()
  if (!nameProblem(base, playlists)) return base
  for (let n = 2; ; n++) {
    const candidate = `${base} (${n})`
    if (!nameProblem(candidate, playlists)) return candidate
  }
}

const songs = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'song' : 'songs'}`

/**
 * What to tell the user after an import: "Imported 18 of 20 songs into “Road trip”."
 *
 * @requirement REQ-PL-005
 * @see docs/srs/05-playlists.md
 */
export function importedMessage(result: M3uImport, playlistName: string, fileName: string): string {
  if (result.total === 0) return `“${fileName}” lists no songs. No playlist was created.`
  if (result.found === 0) {
    const notFound =
      result.total === 1
        ? `The song in “${fileName}” wasn't found`
        : `None of the ${songs(result.total)} in “${fileName}” were found`
    return `${notFound} in your library. No playlist was created.`
  }
  const imported = `Imported ${result.found.toLocaleString()} of ${songs(result.total)} into “${playlistName}”.`
  if (!result.repeats) return imported
  return `${imported} ${result.repeats === 1 ? '1 song was' : `${result.repeats.toLocaleString()} songs were`} listed more than once and added once.`
}
