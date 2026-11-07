import { describe, expect, it } from 'vitest'
import type { PlaylistRecord, SongRecord } from '../../db/schema'
import {
  createSongMatcher,
  decodeM3u,
  entryPathParts,
  exportFileName,
  importedMessage,
  m3uEntries,
  matchM3u,
  playlistNameFromFile,
  playlistToM3u,
  uniquePlaylistName,
} from './m3u'

function song(sourceId: string, relPath: string, extra: Partial<SongRecord> = {}): SongRecord {
  return {
    id: `${sourceId}:${relPath}`,
    sourceId,
    relPath,
    format: 'mp3',
    size: 1,
    lastModified: 0,
    title: 'Title',
    artist: 'Artist',
    album: 'Album',
    albumKey: 'album',
    addedAt: 0,
    ...extra,
  }
}

const byId = (...songs: SongRecord[]) => new Map(songs.map((s) => [s.id, s]))

describe('REQ-PL-004: export a playlist to an m3u file', () => {
  it('writes #EXTM3U, then #EXTINF and the path inside the music folder for each song, in order', () => {
    const sunrise = song('s1', 'The Test Tones/First Light/01 - Sunrise.mp3', {
      title: 'Sunrise',
      artist: 'The Test Tones',
      duration: 61.6,
    })
    const noon = song('s1', 'Noon.flac', { title: 'Noon', artist: 'Ánh Dương', duration: 1 })
    expect(playlistToM3u([noon.id, sunrise.id], byId(sunrise, noon))).toBe(
      [
        '#EXTM3U',
        '#EXTINF:1,Ánh Dương - Noon',
        'Noon.flac',
        '#EXTINF:62,The Test Tones - Sunrise',
        'The Test Tones/First Light/01 - Sunrise.mp3',
        '',
      ].join('\n'),
    )
  })

  it('exports songs no longer in the library with their last known path, -1 seconds and the file name', () => {
    expect(playlistToM3u(['gone:Old Album/07 - Lost Song.mp3'], new Map())).toBe(
      '#EXTM3U\n#EXTINF:-1,07 - Lost Song\nOld Album/07 - Lost Song.mp3\n',
    )
  })

  it('uses -1 seconds for a song without a known duration, and keeps tags on one line', () => {
    const s = song('s1', 'a.mp3', { title: 'Two\nlines', artist: 'A\r\nB', duration: undefined })
    expect(playlistToM3u([s.id], byId(s))).toBe('#EXTM3U\n#EXTINF:-1,A B - Two lines\na.mp3\n')
  })

  it('exports an empty playlist as only #EXTM3U', () => {
    expect(playlistToM3u([], new Map())).toBe('#EXTM3U\n')
  })

  it('suggests {playlist name}.m3u8, replacing characters file names cannot hold', () => {
    expect(exportFileName('Road trip')).toBe('Road trip.m3u8')
    expect(exportFileName('AC/DC: best?')).toBe('AC_DC_ best_.m3u8')
    expect(exportFileName('   ')).toBe('Playlist.m3u8')
  })

  it('round-trips through import', () => {
    const songs = [song('s1', 'B/02 - Two.mp3'), song('s1', 'A/01 - One.mp3'), song('s1', 'C/Ünïcode 夜.flac')]
    const text = playlistToM3u(
      songs.map((s) => s.id),
      byId(...songs),
    )
    const bytes = new TextEncoder().encode(text)
    expect(matchM3u(decodeM3u(bytes, 'x.m3u8'), songs).songIds).toEqual(songs.map((s) => s.id))
  })
})

describe('REQ-PL-005: import a playlist from an m3u file', () => {
  describe('reading the file', () => {
    it('reads .m3u8 as UTF-8, dropping a byte order mark', () => {
      const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('#EXTM3U\nMùa thu.mp3\n')])
      expect(m3uEntries(decodeM3u(bytes, 'list.M3U8'))).toEqual(['Mùa thu.mp3'])
    })

    it('reads .m3u as UTF-8 when it is valid UTF-8', () => {
      expect(decodeM3u(new TextEncoder().encode('Café €.mp3'), 'list.m3u')).toBe('Café €.mp3')
    })

    it('reads .m3u as Windows-1252 when it is not valid UTF-8', () => {
      // "Café €.mp3" in Windows-1252: é = 0xE9, € = 0x80.
      const bytes = new Uint8Array([0x43, 0x61, 0x66, 0xe9, 0x20, 0x80, 0x2e, 0x6d, 0x70, 0x33])
      expect(decodeM3u(bytes, 'list.m3u')).toBe('Café €.mp3')
      expect(decodeM3u(new Uint8Array([0x8a, 0x93, 0x94, 0x96, 0x9f, 0xff]).buffer, 'x.m3u')).toBe('Š“”–Ÿÿ')
    })

    it('never falls back for .m3u8 (invalid bytes become replacement characters)', () => {
      expect(decodeM3u(new Uint8Array([0x61, 0xe9]), 'list.m3u8')).toBe('a\uFFFD')
    })

    it('keeps path lines only: ignores # lines and empty lines, any line ending', () => {
      const text = '#EXTM3U\r\n#EXTINF:12,A - B\r\n  a.mp3  \r\n\r\n#comment\rb.mp3\n\n   \nc.mp3'
      expect(m3uEntries(text)).toEqual(['a.mp3', 'b.mp3', 'c.mp3'])
    })
  })

  describe('path normalisation', () => {
    it.each([
      ['Album/01 Song.mp3', ['Album', '01 Song.mp3']],
      ['Album\\01 Song.mp3', ['Album', '01 Song.mp3']],
      ['./Album/01 Song.mp3', ['Album', '01 Song.mp3']],
      ['.\\Album\\01 Song.mp3', ['Album', '01 Song.mp3']],
      ['/home/me/Music/Album/01 Song.mp3', ['home', 'me', 'Music', 'Album', '01 Song.mp3']],
      ['C:\\Users\\Me\\Music\\Album\\01 Song.mp3', ['C:', 'Users', 'Me', 'Music', 'Album', '01 Song.mp3']],
      ['\\\\server\\share\\Album\\01 Song.mp3', ['server', 'share', 'Album', '01 Song.mp3']],
      ['Music//Album/./01 Song.mp3', ['Music', 'Album', '01 Song.mp3']],
      ['../Other/../Album/01 Song.mp3', ['Album', '01 Song.mp3']],
      ['file:///C:/Users/Me/Music/Album/01%20Song.mp3', ['C:', 'Users', 'Me', 'Music', 'Album', '01 Song.mp3']],
      ['file:///home/me/M%C3%B9a%20thu.mp3', ['home', 'me', 'Mùa thu.mp3']],
      ['FILE://server/share/a%23b.mp3', ['server', 'share', 'a#b.mp3']],
      ['file:/home/me/a.mp3', ['home', 'me', 'a.mp3']],
      ['file:///home/me/bad%zz.mp3', ['home', 'me', 'bad%zz.mp3']],
    ])('%s', (entry, parts) => {
      expect(entryPathParts(entry)).toEqual(parts)
    })

    it.each(['http://example.com/a.mp3', 'https://example.com/stream.mp3', 'HTTPS://x/y.mp3', 'ftp://x/y.mp3', '.', './', '..'])(
      'gives nothing for %s',
      (entry) => {
        expect(entryPathParts(entry)).toBeNull()
      },
    )
  })

  describe('matching', () => {
    const songs = [
      { id: 'a:Rock/Live/Song.mp3', relPath: 'Rock/Live/Song.mp3' },
      { id: 'a:Rock/Studio/Song.mp3', relPath: 'Rock/Studio/Song.mp3' },
      { id: 'a:Pop/Song.mp3', relPath: 'Pop/Song.mp3' },
      { id: 'a:Only.mp3', relPath: 'Only.mp3' },
    ]
    const match = createSongMatcher(songs)

    it('picks the song whose path ends with the most of the entry’s trailing parts', () => {
      expect(match(['D:', 'Music', 'Rock', 'Studio', 'Song.mp3'])).toBe('a:Rock/Studio/Song.mp3')
      expect(match(['Studio', 'Song.mp3'])).toBe('a:Rock/Studio/Song.mp3')
      expect(match(['x', 'Pop', 'Song.mp3'])).toBe('a:Pop/Song.mp3')
    })

    it('compares without case', () => {
      expect(match(['ROCK', 'studio', 'SONG.MP3'])).toBe('a:Rock/Studio/Song.mp3')
      expect(match(['only.Mp3'])).toBe('a:Only.mp3')
    })

    it('compares composed and decomposed Unicode names as equal', () => {
      const m = createSongMatcher([{ id: 'a:Mùa.mp3', relPath: 'Mùa.mp3' }])
      expect(m(['Mu\u0300a.mp3'])).toBe('a:Mùa.mp3')
    })

    it('needs at least the file name to match', () => {
      expect(match(['Rock', 'Studio', 'Other.mp3'])).toBeNull()
      expect(match(['Song.flac'])).toBeNull()
    })

    it('matches a file name alone, even when the folders differ', () => {
      expect(match(['Elsewhere', 'Only.mp3'])).toBe('a:Only.mp3')
    })

    it('on a tie, picks the path first in alphabetical order', () => {
      // Only the file name matches: Pop/… < Rock/Live/… < Rock/Studio/…
      expect(match(['Song.mp3'])).toBe('a:Pop/Song.mp3')
      expect(match(['Jazz', 'Song.mp3'])).toBe('a:Pop/Song.mp3')
      // "Rock" isn't next to the file name in either Rock path: both score 1, so Pop still wins.
      expect(match(['Rock', 'Song.mp3'])).toBe('a:Pop/Song.mp3')
    })

    it('orders paths alphabetically without case and with numbers in order', () => {
      const m = createSongMatcher([
        { id: 's:B/x.mp3', relPath: 'B/x.mp3' },
        { id: 's:a/x.mp3', relPath: 'a/x.mp3' },
      ])
      expect(m(['x.mp3'])).toBe('s:a/x.mp3')
      const n = createSongMatcher([
        { id: 's:Disc 10/x.mp3', relPath: 'Disc 10/x.mp3' },
        { id: 's:Disc 2/x.mp3', relPath: 'Disc 2/x.mp3' },
      ])
      expect(n(['x.mp3'])).toBe('s:Disc 2/x.mp3')
    })

    it('on a tie with the same path (in two folders), picks one song every time', () => {
      const m = createSongMatcher([
        { id: 'z:A/x.mp3', relPath: 'A/x.mp3' },
        { id: 'b:A/x.mp3', relPath: 'A/x.mp3' },
      ])
      expect(m(['A', 'x.mp3'])).toBe('b:A/x.mp3')
    })

    it('a longer library path still matches all of a shorter entry', () => {
      expect(match(['Live', 'Song.mp3'])).toBe('a:Rock/Live/Song.mp3')
    })
  })

  describe('a whole file', () => {
    const songs = [
      { id: 's:Album/01 One.mp3', relPath: 'Album/01 One.mp3' },
      { id: 's:Album/02 Two.mp3', relPath: 'Album/02 Two.mp3' },
      { id: 's:Album/03 Three.mp3', relPath: 'Album/03 Three.mp3' },
    ]

    it('keeps the file’s order, leaves out entries not found and web URLs', () => {
      const text = [
        '#EXTM3U',
        '#EXTINF:1,A - Three',
        'C:\\Music\\Album\\03 Three.mp3',
        'https://radio.example.com/live.mp3',
        'Album/Missing.mp3',
        'file:///C:/Music/Album/01%20One.mp3',
      ].join('\n')
      expect(matchM3u(text, songs)).toEqual({
        songIds: ['s:Album/03 Three.mp3', 's:Album/01 One.mp3'],
        total: 4,
        found: 2,
        repeats: 0,
      })
    })

    it('adds a song listed more than once only once (a song is in a playlist at most once, REQ-PL-002)', () => {
      const text = 'Album/02 Two.mp3\n./album/02 two.MP3\nAlbum/01 One.mp3\nAlbum/02 Two.mp3\n'
      expect(matchM3u(text, songs)).toEqual({
        songIds: ['s:Album/02 Two.mp3', 's:Album/01 One.mp3'],
        total: 4,
        found: 4,
        repeats: 2,
      })
    })

    it('finds nothing in an empty file', () => {
      expect(matchM3u('#EXTM3U\n', songs)).toEqual({ songIds: [], total: 0, found: 0, repeats: 0 })
    })
  })

  describe('naming the new playlist', () => {
    const playlist = (name: string): PlaylistRecord => ({ id: name, name, createdAt: 0, updatedAt: 0, songIds: [] })

    it('names it after the file, without its extension', () => {
      expect(playlistNameFromFile('Road trip.m3u8')).toBe('Road trip')
      expect(playlistNameFromFile('Old.list.M3U')).toBe('Old.list')
      expect(playlistNameFromFile('.m3u')).toBe('Imported playlist')
    })

    it('adds a number when the name is taken (ignoring case), never reusing an existing name', () => {
      expect(uniquePlaylistName('Road trip', [playlist('Chill')])).toBe('Road trip')
      expect(uniquePlaylistName('Road trip', [playlist('road TRIP')])).toBe('Road trip (2)')
      expect(uniquePlaylistName('Road trip', [playlist('Road trip'), playlist('Road trip (2)')])).toBe('Road trip (3)')
    })
  })

  describe('messages', () => {
    it('says how many songs were imported and how many there were', () => {
      expect(importedMessage({ songIds: [], total: 20, found: 18, repeats: 0 }, 'Road trip', 'Road trip.m3u')).toBe(
        'Imported 18 of 20 songs into “Road trip”.',
      )
      expect(importedMessage({ songIds: [], total: 1, found: 1, repeats: 0 }, 'One', 'One.m3u')).toBe(
        'Imported 1 of 1 song into “One”.',
      )
    })

    it('mentions songs listed more than once', () => {
      expect(importedMessage({ songIds: [], total: 5, found: 4, repeats: 1 }, 'Mix', 'Mix.m3u')).toBe(
        'Imported 4 of 5 songs into “Mix”. 1 song was listed more than once and added once.',
      )
    })

    it('says when nothing was found and no playlist was created', () => {
      expect(importedMessage({ songIds: [], total: 3, found: 0, repeats: 0 }, '', 'Mix.m3u')).toBe(
        'None of the 3 songs in “Mix.m3u” were found in your library. No playlist was created.',
      )
      expect(importedMessage({ songIds: [], total: 1, found: 0, repeats: 0 }, '', 'Mix.m3u')).toBe(
        "The song in “Mix.m3u” wasn't found in your library. No playlist was created.",
      )
      expect(importedMessage({ songIds: [], total: 0, found: 0, repeats: 0 }, '', 'Empty.m3u')).toBe(
        '“Empty.m3u” lists no songs. No playlist was created.',
      )
    })
  })
})
