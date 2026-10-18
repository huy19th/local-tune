import { describe, expect, it } from 'vitest'
import {
  BATCH_FIELDS,
  batchChangesOf,
  batchProblemsOf,
  batchSummaryOf,
  batchValuesOf,
  sharedCoverOf,
  sharedValuesOf,
  type BatchResult,
} from './batch'
import type { TagValues } from './form'

const song = (change: Partial<TagValues> = {}): TagValues => ({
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

const image = (...bytes: number[]) => ({ mimeType: 'image/png', data: new Uint8Array(bytes) })

const result = (change: Partial<BatchResult> = {}): BatchResult => ({
  saved: 0,
  readOnly: 0,
  refused: 0,
  stopped: 0,
  failed: [],
  ...change,
})

describe('REQ-TAG-004: batch-edit tags for several songs', () => {
  it('leaves out title and track number', () => {
    expect(BATCH_FIELDS.map((f) => f.key)).toEqual(['artist', 'album', 'albumArtist', 'genre', 'disc', 'year'])
  })

  it('shows a value only when every song has it; otherwise "Multiple values"', () => {
    const shared = sharedValuesOf([song({ title: 'A', track: '1' }), song({ title: 'B', track: '2', year: '2020', genre: ' Electronic ' })])
    expect(shared).toEqual({
      artist: 'The Test Tones',
      album: 'First Light',
      albumArtist: '',
      genre: 'Electronic',
      disc: '1',
      year: null,
    })
    expect(batchValuesOf(shared)).toMatchObject({ year: '', album: 'First Light' })
  })

  it('changes only the fields the user changed; a field left at "Multiple values" changes nothing', () => {
    const shared = sharedValuesOf([song(), song({ year: '2020', albumArtist: 'X' })])
    expect(batchChangesOf(shared, batchValuesOf(shared))).toEqual({})
    expect(batchChangesOf(shared, { ...batchValuesOf(shared), album: 'Second Light', year: '1999' })).toEqual({
      album: 'Second Light',
      year: 1999,
    })
  })

  it('removes a shared tag from every song when it is emptied', () => {
    const shared = sharedValuesOf([song(), song()])
    expect(batchChangesOf(shared, { ...batchValuesOf(shared), genre: '', disc: '' })).toEqual({ genre: '', disc: 0 })
  })

  it('validates numbers like the one-song editor', () => {
    const values = batchValuesOf(sharedValuesOf([song(), song()]))
    expect(batchProblemsOf({ ...values, disc: 'two', year: '0' })).toEqual({
      disc: 'Disc must be a whole number from 1 to 999, or empty.',
      year: 'Year must be a whole number from 1 to 9999, or empty.',
    })
    expect(batchProblemsOf(values)).toEqual({})
  })

  it('shares a cover only when every song has the same one, byte for byte', () => {
    const fold = (covers: (ReturnType<typeof image> | null)[]) => covers.reduce(sharedCoverOf, undefined)
    expect(fold([image(1, 2), image(1, 2), image(1, 2)])).toEqual(image(1, 2))
    expect(fold([null, null])).toBeNull()
    expect(fold([image(1, 2), image(1, 3)])).toBe('multiple')
    expect(fold([image(1, 2), null])).toBe('multiple')
    expect(fold([null, image(1, 2)])).toBe('multiple')
    expect(fold([image(1), image(2), image(1)])).toBe('multiple')
  })

  it('sums up what a save did', () => {
    expect(batchSummaryOf(result({ saved: 12 }))).toBe('Saved tags of 12 songs.')
    expect(batchSummaryOf(result({ saved: 1, readOnly: 1 }))).toBe('Saved tags of 1 song. 1 WAV song was skipped.')
    expect(
      batchSummaryOf(result({ saved: 2, refused: 3, stopped: 4, failed: [{ title: 'Noon', reason: 'damaged' }] })),
    ).toBe(
      "Saved tags of 2 songs. 1 song couldn't be saved. 3 songs in folders Local Tune may not change were skipped. Stopped before the last 4 songs.",
    )
  })
})
