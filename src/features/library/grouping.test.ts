import { describe, expect, it } from 'vitest'
import type { SongRecord } from '../../db/schema'
import { groupAlbums, groupArtists, songArtists, splitArtists, UNKNOWN_ALBUM, UNKNOWN_ARTIST } from './grouping'
import { albumKeyOf } from './scanner'

let nextId = 0
const song = (title: string, extra: Partial<SongRecord> = {}): SongRecord => {
  const base = { artist: 'Artist', album: 'Album', ...extra }
  return {
    id: `s:${nextId++}`,
    sourceId: 's',
    relPath: title,
    format: 'mp3',
    size: 1,
    lastModified: 1,
    title,
    addedAt: 1,
    ...base,
    albumKey: albumKeyOf(base.album, base.albumArtist, base.artist),
  }
}

const titles = (songs: SongRecord[]) => songs.map((s) => s.title)

describe('REQ-LIB-005: group songs into albums', () => {
  it('groups by album name + album artist, so same-named albums by different artists stay apart', () => {
    const albums = groupAlbums([
      song('a', { album: 'Greatest Hits', artist: 'Queen' }),
      song('b', { album: 'Greatest Hits', artist: 'ABBA' }),
      song('c', { album: 'Greatest Hits', artist: 'Queen' }),
    ])
    expect(albums.map((a) => [a.name, a.artist, titles(a.songs)])).toEqual([
      ['Greatest Hits', 'ABBA', ['b']],
      ['Greatest Hits', 'Queen', ['a', 'c']],
    ])
  })

  it('uses the album artist when present, the artist otherwise', () => {
    const albums = groupAlbums([
      song('one', { album: 'Mix', artist: 'A', albumArtist: 'Various Artists' }),
      song('two', { album: 'Mix', artist: 'B', albumArtist: 'Various Artists' }),
      // Same album and artist names in different case still group together.
      song('three', { album: 'mix ', artist: 'C', albumArtist: 'various artists' }),
    ])
    expect(albums).toHaveLength(1)
    expect(albums[0]).toMatchObject({ name: 'Mix', artist: 'Various Artists' })
    expect(titles(albums[0]!.songs)).toEqual(['one', 'three', 'two'])
  })

  it('orders songs by disc, then track; a missing disc counts as disc 1', () => {
    const [album] = groupAlbums([
      song('d2t1', { disc: 2, track: 1 }),
      song('d1t2', { disc: 1, track: 2 }),
      song('t3', { track: 3 }),
      song('d1t1', { disc: 1, track: 1 }),
    ])
    expect(titles(album!.songs)).toEqual(['d1t1', 'd1t2', 't3', 'd2t1'])
  })

  it('takes the cover and year from the first song that has them', () => {
    const [album] = groupAlbums([song('2', { track: 2, coverId: 'c2', year: 2020 }), song('1', { track: 1 })])
    expect(album).toMatchObject({ coverId: 'c2', year: 2020 })
    expect(groupAlbums([song('x')])[0]!.coverId).toBeUndefined()
  })

  it('sorts albums by name, with "Unknown Album" last', () => {
    const albums = groupAlbums([
      song('u', { album: UNKNOWN_ALBUM }),
      song('z', { album: 'Zebra' }),
      song('a', { album: 'apple' }),
    ])
    expect(albums.map((a) => a.name)).toEqual(['apple', 'Zebra', UNKNOWN_ALBUM])
  })
})

describe('REQ-LIB-006: group albums into artists', () => {
  it('lists artists alphabetically with their albums and songs, "Unknown Artist" last', () => {
    const artists = groupArtists(
      groupAlbums([
        song('u', { artist: UNKNOWN_ARTIST }),
        song('b1', { artist: 'beta', album: 'B1' }),
        song('a1', { artist: 'Alpha', album: 'A1' }),
        song('a2', { artist: 'Alpha', album: 'A2' }),
        song('a3', { artist: 'alpha', album: 'A2' }),
      ]),
    )
    expect(artists.map((a) => [a.name, a.albums.length, a.songs.length])).toEqual([
      ['Alpha', 2, 3],
      ['beta', 1, 1],
      [UNKNOWN_ARTIST, 1, 1],
    ])
  })

  it('puts a song under its artist only, ignoring the album artist', () => {
    const artists = groupArtists(
      groupAlbums([
        song('one', { album: 'Mix', artist: 'A', albumArtist: 'Various Artists' }),
        song('two', { album: 'Mix', artist: 'B', albumArtist: 'Various Artists' }),
        song('solo', { album: 'Solo', artist: 'A' }),
        song('k', { album: 'K', artist: '지다', albumArtist: 'JIDA' }),
      ]),
    )
    const byName = new Map(artists.map((a) => [a.name, a]))
    expect([...byName.keys()]).toEqual(['A', 'B', '지다'])
    expect(byName.get('A')!.albums.map((a) => a.name)).toEqual(['Mix', 'Solo'])
    expect(titles(byName.get('A')!.songs)).toEqual(['one', 'solo'])
    expect(titles(byName.get('B')!.songs)).toEqual(['two'])
    expect(titles(byName.get('지다')!.songs)).toEqual(['k'])
  })

  it('does not split "feat.", "&" or "/" in an artist name', () => {
    const artists = groupArtists(
      groupAlbums([song('x', { artist: 'A feat. B' }), song('y', { artist: 'Simon & Garfunkel' }), song('z', { artist: 'AC/DC' })]),
    )
    expect(artists.map((a) => a.name)).toEqual(['A feat. B', 'AC/DC', 'Simon & Garfunkel'])
  })
})

describe('REQ-LIB-011: several artists in one tag', () => {
  it('splits each value at ";", trims, and drops empty parts and repeats ignoring case', () => {
    expect(splitArtists(['A; B'])).toEqual(['A', 'B'])
    expect(splitArtists([' A ;;B; a ', 'C'])).toEqual(['A', 'B', 'C'])
    expect(splitArtists(['Simon & Garfunkel'])).toEqual(['Simon & Garfunkel'])
    expect(splitArtists([' ; '])).toEqual([UNKNOWN_ARTIST])
  })

  it("uses the tag's several values when there are some", () => {
    expect(songArtists({ artist: 'A & B', artists: ['A', 'B; C'] })).toEqual(['A', 'B', 'C'])
    expect(songArtists({ artist: 'A;B' })).toEqual(['A', 'B'])
  })

  it('lists a song under each of its artists', () => {
    const artists = groupArtists(
      groupAlbums([song('duet', { album: 'X', artist: 'A; B' }), song('solo', { album: 'Y', artist: 'b' })]),
    )
    expect(artists.map((a) => [a.name, a.albums.map((al) => al.name), titles(a.songs)])).toEqual([
      ['A', ['X'], ['duet']],
      ['B', ['X', 'Y'], ['duet', 'solo']],
    ])
  })

  it('orders an artist\'s albums oldest first, and their songs album by album', () => {
    const [artist] = groupArtists(
      groupAlbums([
        song('new2', { album: 'New', year: 2020, track: 2 }),
        song('old1', { album: 'Old', year: 1990, track: 1 }),
        song('none', { album: 'Undated' }),
        song('new1', { album: 'New', year: 2020, track: 1 }),
      ]),
    )
    expect(artist!.albums.map((a) => a.name)).toEqual(['Old', 'New', 'Undated'])
    expect(titles(artist!.songs)).toEqual(['old1', 'new1', 'new2', 'none'])
  })
})
