import { describe, expect, it } from 'vitest'
import {
  changesOf,
  EDITABLE_FORMATS,
  mismatchOf,
  problemsOf,
  valuesOf,
  withChanges,
  type ReadBack,
  type TagValues,
} from './form'

const values = (change: Partial<TagValues> = {}): TagValues => ({
  title: 'Sunrise',
  artist: 'The Test Tones',
  album: 'First Light',
  albumArtist: '',
  track: '1',
  disc: '1',
  year: '2021',
  genre: 'Electronic',
  ...change,
})

describe('REQ-TAG-001: edit a song’s tags', () => {
  it('starts from the file’s tags: several values joined, numbers without totals, missing ones empty', () => {
    expect(
      valuesOf({ title: ['Sunrise'], artist: ['A', 'B'], album: [], trackNumber: ['03/12'], discNumber: ['0'], date: ['2021-05-01'] }),
    ).toEqual({ title: 'Sunrise', artist: 'A; B', album: '', albumArtist: '', track: '3', disc: '', year: '2021', genre: '' })
  })

  it('accepts whole numbers in range or empty, and rejects anything else with a message', () => {
    expect(problemsOf(values())).toEqual({})
    expect(problemsOf(values({ track: '', disc: ' ', year: '' }))).toEqual({})
    expect(problemsOf(values({ track: '7a', disc: '0', year: '2021.5' }))).toEqual({
      track: 'Track must be a whole number from 1 to 9999, or empty.',
      disc: 'Disc must be a whole number from 1 to 999, or empty.',
      year: 'Year must be a whole number from 1 to 9999, or empty.',
    })
    expect(problemsOf(values({ track: '-1', year: '10000' }))).toEqual({
      track: expect.any(String),
      year: expect.any(String),
    })
  })

  it('writes only changed tags, trimmed; an emptied field becomes a removal', () => {
    const initial = values()
    expect(changesOf(initial, values({ title: ' Sunrise ' }))).toEqual({})
    expect(
      changesOf(initial, values({ title: '  Dawn ', albumArtist: 'Various', genre: '', track: '7', year: '' })),
    ).toEqual({ title: 'Dawn', albumArtist: 'Various', genre: '', track: 7, year: 0 })
  })
})

describe('REQ-TAG-002: safe write-back of tags', () => {
  const props = {
    title: ['Sunrise'],
    artist: ['A', 'B'],
    albumArtist: ['The Test Tones'],
    trackNumber: ['1/4'],
    discNumber: ['1'],
    totalDiscs: ['2'],
    date: ['2021-05-01'],
    comment: ['Keep this comment'],
    replayGainTrackGain: ['-6.50 dB'],
  }

  it('changes only the named tags and passes every other tag on', () => {
    expect(withChanges(props, { title: 'Dawn', genre: 'Jazz' })).toEqual({ ...props, title: ['Dawn'], genre: ['Jazz'] })
    expect(withChanges(props, {})).toEqual(props)
  })

  it('leaves removed tags out of the map, totals included', () => {
    const next = withChanges(props, { albumArtist: '', year: 0, track: 0, disc: 0 })
    expect(next).toEqual({ title: props.title, artist: props.artist, comment: props.comment, replayGainTrackGain: props.replayGainTrackGain })
  })

  it('keeps a stored total with a new track or disc number', () => {
    expect(withChanges(props, { track: 7, disc: 2, year: 1999 })).toMatchObject({
      trackNumber: ['7/4'],
      discNumber: ['2'],
      totalDiscs: ['2'],
      date: ['1999'],
    })
    expect(withChanges({}, { track: 7 })).toEqual({ trackNumber: ['7'] })
  })

  const read = (change: Partial<ReadBack> = {}): ReadBack => ({
    title: 'Dawn',
    artist: 'The Test Tones',
    genre: ['Jazz'],
    year: 1999,
    track: { no: 7 },
    disk: { no: null },
    ...change,
  })

  it('finds a changed tag that didn’t read back as written', () => {
    expect(mismatchOf({ title: 'Dawn', genre: 'Jazz', year: 1999, track: 7 }, read())).toBeNull()
    expect(mismatchOf({ title: 'Dusk' }, read())).toBe('title')
    expect(mismatchOf({ track: 8 }, read())).toBe('track')
    expect(mismatchOf({ disc: 2 }, read())).toBe('disc')
  })

  it('accepts a removed tag only when it reads back as missing', () => {
    expect(mismatchOf({ album: '', disc: 0 }, read())).toBeNull()
    expect(mismatchOf({ year: 0 }, read())).toBe('year')
    expect(mismatchOf({ albumArtist: '' }, read({ albumartist: '' }))).toBe('album artist')
  })

  it('edits mp3, m4a and flac; WAV is read-only', () => {
    expect([...EDITABLE_FORMATS].sort()).toEqual(['flac', 'm4a', 'mp3'])
  })
})
