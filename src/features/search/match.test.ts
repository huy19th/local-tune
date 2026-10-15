import { describe, expect, it } from 'vitest'
import type { SongRecord } from '../../db/schema'
import { filterBySearch, normalize, searchWords, songFields } from './match'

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

const titles = (songs: readonly SongRecord[]) => songs.map((s) => s.title)

describe('REQ-LIB-007: search matching', () => {
  it('ignores case and accents, including the Vietnamese đ', () => {
    expect(normalize('Mùa Thu Hà Nội')).toBe('mua thu ha noi')
    expect(normalize('Beyoncé')).toBe('beyonce')
    expect(normalize('Đà Lạt')).toBe('da lat')
  })

  it('splits the query into words, ignoring surrounding and repeated spaces', () => {
    expect(searchWords('  Adele   HELLO ')).toEqual(['adele', 'hello'])
    expect(searchWords('   ')).toEqual([])
  })

  const songs = [
    song('Hello', { artist: 'Adele', album: '25' }),
    song('Hello', { artist: 'Lionel Richie', album: 'Can’t Slow Down' }),
    song('Halo', { artist: 'Beyoncé', album: 'I Am... Sasha Fierce' }),
    song('Track 1', { artist: 'Various', albumArtist: 'The Compilers', album: 'Hello Hits' }),
    song('Mùa thu Hà Nội', { artist: '山田 花子' }),
  ]
  const search = (query: string) => titles(filterBySearch(songs, query, songFields))

  it('returns every song, in order, for an empty query', () => {
    expect(filterBySearch(songs, '', songFields)).toBe(songs)
    expect(filterBySearch(songs, '  ', songFields)).toBe(songs)
  })

  it('matches every word, in any order, across title, artist and album artist', () => {
    expect(search('adele hello')).toEqual(['Hello'])
    expect(search('hello adele')).toEqual(['Hello'])
    expect(search('hello')).toEqual(['Hello', 'Hello'])
    expect(search('beyonce')).toEqual(['Halo'])
    expect(search('compilers')).toEqual(['Track 1'])
    expect(search('mua thu')).toEqual(['Mùa thu Hà Nội'])
    expect(search('花子')).toEqual(['Mùa thu Hà Nội'])
  })

  it('does not search the album name for songs', () => {
    expect(search('fierce')).toEqual([])
    expect(search('hits')).toEqual([])
  })

  it('does not let a word span two fields', () => {
    expect(search('hello\nadele')).toEqual(['Hello'])
    expect(search('halobeyonce')).toEqual([])
  })
})
