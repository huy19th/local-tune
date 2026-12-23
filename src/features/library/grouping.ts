import type { SongRecord } from '../../db/schema'
import { compareDiscTrack } from './sort'

export interface Album {
  /** The songs' shared `albumKey`: album + (album artist ?? artist), ignoring case. */
  key: string
  name: string
  /** Album artist, or the artist when the tag is missing. */
  artist: string
  year?: number
  /** Cover of the first song that has one. */
  coverId?: string
  /** Ordered by disc, then track. */
  songs: SongRecord[]
}

export interface Artist {
  /** Name ignoring case and surrounding spaces. */
  key: string
  name: string
  /** Albums with at least one of the artist's songs, oldest first. */
  albums: Album[]
  /** The artist's songs, album by album in the same order as `albums`. */
  songs: SongRecord[]
}

/** Shown when a song has no artist / album tag (REQ-LIB-002). */
export const UNKNOWN_ARTIST = 'Unknown Artist'
export const UNKNOWN_ALBUM = 'Unknown Album'

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

export const artistKeyOf = (name: string) => name.trim().toLowerCase()

/**
 * The artists named by an artist tag's values: each value split at ";" (what Windows writes between several
 * artists), trimmed, without empty parts or repeats (ignoring case). "&", ",", "/" and "feat." are not split, so
 * "Simon & Garfunkel" and "AC/DC" stay whole. Never empty: no name at all gives "Unknown Artist".
 *
 * @requirement REQ-LIB-011
 * @see docs/srs/02-library.md
 */
export function splitArtists(values: readonly string[]): string[] {
  const names = new Map<string, string>()
  for (const value of values) {
    for (const part of value.split(';')) {
      const name = part.trim()
      if (name && !names.has(artistKeyOf(name))) names.set(artistKeyOf(name), name)
    }
  }
  return names.size > 0 ? [...names.values()] : [UNKNOWN_ARTIST]
}

/**
 * A song's artists: its artist tag's values (`artists` when the tag has several), split as in `splitArtists()`.
 *
 * @requirement REQ-LIB-011
 * @see docs/srs/02-library.md
 */
export const songArtists = (song: Pick<SongRecord, 'artist' | 'artists'>): string[] =>
  splitArtists(song.artists ?? [song.artist])

/** Alphabetical, with the "Unknown …" fallback names last. */
const compareNames = (a: string, b: string, unknown: string) =>
  Number(a === unknown) - Number(b === unknown) || collator.compare(a, b)

/**
 * Groups songs into albums by their `albumKey`, so two albums with the same name but different
 * (album) artists stay apart. Sorted by album name, then artist.
 *
 * @requirement REQ-LIB-005
 * @see docs/srs/02-library.md
 */
export function groupAlbums(songs: readonly SongRecord[]): Album[] {
  const byKey = new Map<string, SongRecord[]>()
  for (const song of songs) {
    const group = byKey.get(song.albumKey)
    if (group) group.push(song)
    else byKey.set(song.albumKey, [song])
  }
  const albums = [...byKey].map(([key, group]): Album => {
    const ordered = group.sort(compareDiscTrack)
    const first = ordered[0]!
    return {
      key,
      name: first.album,
      artist: first.albumArtist ?? first.artist,
      year: ordered.find((s) => s.year)?.year,
      coverId: ordered.find((s) => s.coverId)?.coverId,
      songs: ordered,
    }
  })
  return albums.sort(
    (a, b) => compareNames(a.name, b.name, UNKNOWN_ALBUM) || compareNames(a.artist, b.artist, UNKNOWN_ARTIST),
  )
}

/**
 * Groups albums into artists. A song belongs only to the artist in its artist tag; the album artist tag
 * is ignored, so a compilation shows under each of its track artists and an album artist spelled
 * differently from the track artists ("JIDA" vs "지다") doesn't add a second artist. A song whose tag
 * names several artists ("A; B", or several values) goes under each of them; "A feat. B" is one artist.
 * Sorted alphabetically.
 *
 * @requirement REQ-LIB-006
 * @requirement REQ-LIB-011
 * @see docs/srs/02-library.md
 */
export function groupArtists(albums: readonly Album[]): Artist[] {
  const byKey = new Map<string, { name: string; albums: Map<string, Album>; songs: Set<SongRecord> }>()
  const add = (name: string, album: Album, song: SongRecord) => {
    const key = artistKeyOf(name)
    let artist = byKey.get(key)
    if (!artist) byKey.set(key, (artist = { name, albums: new Map(), songs: new Set() }))
    artist.albums.set(album.key, album)
    artist.songs.add(song)
  }
  for (const album of albums) {
    for (const song of album.songs) for (const name of songArtists(song)) add(name, album, song)
  }

  const artists = [...byKey].map(([key, { name, albums, songs }]): Artist => {
    const ordered = [...albums.values()].sort(
      (a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || compareNames(a.name, b.name, UNKNOWN_ALBUM),
    )
    return { key, name, albums: ordered, songs: ordered.flatMap((album) => album.songs.filter((s) => songs.has(s))) }
  })
  return artists.sort((a, b) => compareNames(a.name, b.name, UNKNOWN_ARTIST))
}
