import { coverProblemOf, imageTypeOf, MAX_COVER_BYTES, type CoverImage } from './cover'
import type { ShownCover } from './CoverField'

/** The image with an object URL to show it; the URL is added to `urls`, for the caller to revoke. */
export function showCover(image: CoverImage, urls: string[]): ShownCover {
  const url = URL.createObjectURL(new Blob([image.data as Uint8Array<ArrayBuffer>], { type: image.mimeType }))
  urls.push(url)
  return { image, url }
}

/**
 * The picked file as a cover image, or why it can't be one. Only the first 5 MB + 1 byte are read: enough to
 * tell a file is too large without reading all of it.
 *
 * @requirement REQ-TAG-003
 * @see docs/srs/06-tags.md
 */
export async function coverImageOf(file: File): Promise<CoverImage | string> {
  const data = new Uint8Array(await file.slice(0, MAX_COVER_BYTES + 1).arrayBuffer())
  const problem = coverProblemOf(data)
  if (problem) return problem
  const mimeType = imageTypeOf(data)!
  try {
    const bitmap = await createImageBitmap(new Blob([data], { type: mimeType }))
    bitmap.close()
  } catch {
    return 'That image can’t be read. Choose another JPEG or PNG.'
  }
  return { mimeType, data }
}
