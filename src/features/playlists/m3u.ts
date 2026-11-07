import type { SongRecord } from '../../db/schema'
import { fileNameOf } from '../song-list/availability'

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
