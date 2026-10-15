import type { PlaylistRecord, SongRecord } from '../../db/schema'
import type { Album, Artist } from '../library/grouping'

/**
 * Search matching for the top search bar: ignores case, accents and surrounding spaces, and every word of
 * the query must appear in one of the item's fields, in any order.
 *
 * @requirement REQ-LIB-007
 * @see docs/srs/02-library.md
 */

/** Lower case without accents: "Hà Nội" → "ha noi". "đ" has no decomposition, so it is mapped by hand. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd')
}

export function searchWords(query: string): string[] {
  return normalize(query).split(/\s+/).filter(Boolean)
}

// Normalised fields by their raw text, so each keystroke doesn't normalise the whole library again.
const normalized = new Map<string, string>()
const MAX_CACHED = 100_000

function haystackOf(fields: readonly (string | undefined)[]): string {
  // Fields are joined by a newline, which a query word (split on whitespace) can never contain.
  const raw = fields.filter(Boolean).join('\n')
  let text = normalized.get(raw)
  if (text === undefined) {
    if (normalized.size >= MAX_CACHED) normalized.clear()
    normalized.set(raw, (text = normalize(raw)))
  }
  return text
}

/** The items matching `query`; all of them when it is empty. */
export function filterBySearch<T>(
  items: readonly T[],
  query: string,
  fieldsOf: (item: T) => readonly (string | undefined)[],
): readonly T[] {
  const words = searchWords(query)
  if (!words.length) return items
  return items.filter((item) => {
    const haystack = haystackOf(fieldsOf(item))
    return words.every((word) => haystack.includes(word))
  })
}

/** Songs and Favorites: title, contributing artist, album artist. */
export const songFields = (song: SongRecord) => [song.title, song.artist, song.albumArtist]
/** Albums: album title. */
export const albumFields = (album: Album) => [album.name]
/** Artists: contributing artist. */
export const artistFields = (artist: Artist) => [artist.name]
/** Playlists: playlist name. */
export const playlistFields = (playlist: PlaylistRecord) => [playlist.name]
