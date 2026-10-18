/**
 * Cover art logic for the tag editor: which embedded picture is the cover, which images are accepted, and how
 * a save changes the file's pictures. Pure, so it is unit-tested without taglib or a file.
 */

/** An image as embedded in an audio file. */
export interface CoverImage {
  readonly mimeType: string
  readonly data: Uint8Array
}

/** An embedded picture, in the shape of taglib's `Picture`. */
export interface EmbeddedPicture extends CoverImage {
  readonly type: string
  readonly description?: string
}

/** The largest image accepted as a cover. */
export const MAX_COVER_BYTES = 5 * 1024 * 1024

/** The picture shown as the cover: the front cover, else the first picture; -1 when there are none. */
export function coverIndexOf(pictures: readonly EmbeddedPicture[]): number {
  const front = pictures.findIndex((p) => p.type === 'FrontCover')
  return front >= 0 ? front : pictures.length > 0 ? 0 : -1
}

/** The image type from the file's first bytes (not its name or MIME type); null when it's neither JPEG nor PNG. */
export function imageTypeOf(bytes: Uint8Array): 'image/jpeg' | 'image/png' | null {
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b)
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  return null
}

/**
 * Why an image can't be used as a cover; null when it can (decoding it is still checked by the caller).
 *
 * @requirement REQ-TAG-003
 * @see docs/srs/06-tags.md
 */
export function coverProblemOf(bytes: Uint8Array): string | null {
  if (bytes.length > MAX_COVER_BYTES) return 'The image is larger than 5 MB. Choose a smaller one.'
  if (!imageTypeOf(bytes)) return 'That file isn’t a JPEG or PNG image.'
  return null
}

/**
 * The file's pictures with the cover replaced (`image`) or removed (`null`). The new cover goes first, as a
 * front cover, so readers that show the first picture show it; every other picture is kept, in order.
 *
 * @requirement REQ-TAG-003
 * @see docs/srs/06-tags.md
 */
export function withCover(pictures: readonly EmbeddedPicture[], image: CoverImage | null): EmbeddedPicture[] {
  const index = coverIndexOf(pictures)
  const others = pictures.filter((_, i) => i !== index)
  return image ? [{ type: 'FrontCover', mimeType: image.mimeType, data: image.data, description: '' }, ...others] : others
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, i) => byte === b[i])

/**
 * True when the pictures read back from the written file aren't the ones written: a different count, or a
 * different first picture (the one the library shows).
 *
 * @requirement REQ-TAG-003
 * @see docs/srs/06-tags.md
 */
export function coverMismatch(written: readonly CoverImage[], read: readonly { data: Uint8Array }[] = []): boolean {
  if (written.length !== read.length) return true
  const [first, readFirst] = [written[0], read[0]]
  return !!first && !!readFirst && !sameBytes(first.data, readFirst.data)
}
