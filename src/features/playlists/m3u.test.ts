import { describe, expect, it } from 'vitest'
import type { SongRecord } from '../../db/schema'
import { exportFileName, playlistToM3u } from './m3u'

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
})
