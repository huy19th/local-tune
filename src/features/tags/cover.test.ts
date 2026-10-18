import { describe, expect, it } from 'vitest'
import { coverIndexOf, coverMismatch, coverProblemOf, imageTypeOf, MAX_COVER_BYTES, withCover, type EmbeddedPicture } from './cover'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2])
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 3, 4])

const picture = (type: string, byte: number): EmbeddedPicture => ({ type, mimeType: 'image/jpeg', data: new Uint8Array([byte]) })

describe('REQ-TAG-003: edit a song’s cover art', () => {
  it('takes the front cover as the cover, else the first picture', () => {
    expect(coverIndexOf([picture('BackCover', 1), picture('FrontCover', 2)])).toBe(1)
    expect(coverIndexOf([picture('Other', 1), picture('BackCover', 2)])).toBe(0)
    expect(coverIndexOf([])).toBe(-1)
  })

  it('recognises JPEG and PNG by their bytes', () => {
    expect(imageTypeOf(JPEG)).toBe('image/jpeg')
    expect(imageTypeOf(PNG)).toBe('image/png')
    expect(imageTypeOf(new TextEncoder().encode('GIF89a'))).toBeNull()
    expect(imageTypeOf(new Uint8Array())).toBeNull()
  })

  it('rejects images over 5 MB and files that aren’t JPEG or PNG', () => {
    expect(coverProblemOf(PNG)).toBeNull()
    expect(coverProblemOf(new TextEncoder().encode('not an image'))).toBe('That file isn’t a JPEG or PNG image.')
    const big = new Uint8Array(MAX_COVER_BYTES + 1)
    big.set(JPEG)
    expect(coverProblemOf(big)).toBe('The image is larger than 5 MB. Choose a smaller one.')
    const limit = new Uint8Array(MAX_COVER_BYTES)
    limit.set(JPEG)
    expect(coverProblemOf(limit)).toBeNull()
  })

  it('replaces only the cover, puts the new one first as a front cover, and keeps other pictures in order', () => {
    const back = picture('BackCover', 1)
    const artist = picture('Artist', 3)
    const next = withCover([back, picture('FrontCover', 2), artist], { mimeType: 'image/png', data: PNG })
    expect(next).toEqual([{ type: 'FrontCover', mimeType: 'image/png', data: PNG, description: '' }, back, artist])
    expect(withCover([], { mimeType: 'image/png', data: PNG })).toHaveLength(1)
  })

  it('removes only the cover', () => {
    const back = picture('BackCover', 1)
    expect(withCover([back, picture('FrontCover', 2)], null)).toEqual([back])
    expect(withCover([back], null)).toEqual([])
    expect(withCover([], null)).toEqual([])
  })

  it('checks that the written pictures read back: same count and same first picture', () => {
    const written = [picture('FrontCover', 1), picture('BackCover', 2)]
    expect(coverMismatch(written, [{ data: new Uint8Array([1]) }, { data: new Uint8Array([2]) }])).toBe(false)
    expect(coverMismatch(written, [{ data: new Uint8Array([2]) }, { data: new Uint8Array([1]) }])).toBe(true)
    expect(coverMismatch(written, [{ data: new Uint8Array([1]) }])).toBe(true)
    expect(coverMismatch([], undefined)).toBe(false)
    expect(coverMismatch([], [{ data: new Uint8Array([1]) }])).toBe(true)
  })
})
