import { describe, expect, it } from 'vitest'
import type { SongRecord } from '../../db/schema'
import { formatDuration } from '../../ui/format'
import { compareDiscTrack, sortSongs } from './sort'

const song = (title: string, extra: Partial<SongRecord> = {}): SongRecord => ({
  id: title,
  sourceId: 's',
  relPath: title,
  format: 'mp3',
  size: 1,
  lastModified: 1,
  title,
  artist: 'Artist',
  album: 'Album',
  albumKey: 'k',
  addedAt: 1,
  ...extra,
})

const titles = (songs: SongRecord[]) => songs.map((s) => s.title)

describe('REQ-LIB-004: sorting the Songs view', () => {
  const songs = [
    song('beta', { artist: 'Zed', album: 'Two', duration: 300, addedAt: 3 }),
    song('Alpha', { artist: 'amy', album: 'One', duration: 100, addedAt: 2 }),
    song('Track 10', { artist: 'Amy', album: 'One', track: 10, duration: 200, addedAt: 1 }),
    song('Track 2', { artist: 'Amy', album: 'One', track: 2, duration: 250, addedAt: 4 }),
  ]

  it('sorts by title, ignoring case, with numbers in natural order', () => {
    expect(titles(sortSongs(songs, 'title', false))).toEqual(['Alpha', 'beta', 'Track 2', 'Track 10'])
  })

  it('sorts by artist, then by title', () => {
    expect(titles(sortSongs(songs, 'artist', false))).toEqual(['Alpha', 'Track 2', 'Track 10', 'beta'])
  })

  it('sorts by album, duration and date added, and in reverse', () => {
    expect(titles(sortSongs(songs, 'album', false))).toEqual(['Alpha', 'Track 2', 'Track 10', 'beta'])
    expect(titles(sortSongs(songs, 'duration', false))).toEqual(['Alpha', 'Track 10', 'Track 2', 'beta'])
    expect(titles(sortSongs(songs, 'addedAt', true))).toEqual(['Track 2', 'beta', 'Alpha', 'Track 10'])
  })

  it('sorts Vietnamese titles by letter, not by accent', () => {
    const vi = [song('Đường'), song('Anh'), song('Ánh'), song('Dài')]
    expect(titles(sortSongs(vi, 'title', false)).slice(0, 2)).toEqual(['Anh', 'Ánh'])
  })

  it('breaks ties by title A→Z, even when the main sort is reversed', () => {
    const tied = [song('Cello', { artist: 'B' }), song('banjo', { artist: 'A' }), song('Accordion', { artist: 'A' })]
    expect(titles(sortSongs(tied, 'artist', false))).toEqual(['Accordion', 'banjo', 'Cello'])
    expect(titles(sortSongs(tied, 'artist', true))).toEqual(['Cello', 'Accordion', 'banjo'])
    expect(titles(sortSongs(tied, 'duration', true))).toEqual(['Accordion', 'banjo', 'Cello'])
  })

  it('treats a missing disc number as disc 1 in album order', () => {
    const album = [song('Two', { disc: 1, track: 2 }), song('Four', { track: 4 }), song('One', { disc: 1, track: 1 })]
    expect(titles([...album].sort(compareDiscTrack))).toEqual(['One', 'Two', 'Four'])
  })

  it('does not change the input', () => {
    const input = [...songs]
    sortSongs(input, 'title', true)
    expect(input).toEqual(songs)
  })
})

describe('formatDuration', () => {
  it('formats seconds as m:ss or h:mm:ss', () => {
    expect([0, 5, 75, 600, 3725].map(formatDuration)).toEqual(['0:00', '0:05', '1:15', '10:00', '1:02:05'])
    expect([undefined, NaN, Infinity, -1].map(formatDuration)).toEqual(['–:––', '–:––', '–:––', '–:––'])
  })
})
