import type { SongRecord } from '../../db/schema'

export type SortKey = 'title' | 'artist' | 'album' | 'duration' | 'addedAt'

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

/**
 * Sorts songs for the Songs view. Ties fall back to artist, album, disc, track, title — so albums
 * stay in order when sorting by artist or album.
 *
 * @requirement REQ-LIB-004
 * @see docs/srs/02-library.md
 */
export function sortSongs(songs: readonly SongRecord[], key: SortKey, descending: boolean): SongRecord[] {
  const byKey = (a: SongRecord, b: SongRecord) => {
    switch (key) {
      case 'duration':
        return (a.duration ?? 0) - (b.duration ?? 0)
      case 'addedAt':
        return a.addedAt - b.addedAt
      default:
        return collator.compare(a[key], b[key])
    }
  }
  const tieBreak = (a: SongRecord, b: SongRecord) =>
    collator.compare(a.artist, b.artist) ||
    collator.compare(a.album, b.album) ||
    // A missing disc number means disc 1, so a single-disc album without the tag keeps track order.
    (a.disc ?? 1) - (b.disc ?? 1) ||
    (a.track ?? 0) - (b.track ?? 0) ||
    collator.compare(a.title, b.title)
  return [...songs].sort((a, b) => (descending ? -byKey(a, b) : byKey(a, b)) || tieBreak(a, b))
}
