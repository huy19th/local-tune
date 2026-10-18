import type { AudioFile, TagLib } from 'taglib-wasm'
import { mismatchOf, withChanges, type PropertyMap, type TagChanges } from './form'

// taglib-wasm (~785 KB, mostly its .wasm) and music-metadata load only when the tag editor is used.
let taglib: Promise<TagLib> | undefined
const loadTaglib = () =>
  (taglib ??= import('taglib-wasm')
    .then(({ TagLib }) => TagLib.initialize())
    .catch((err: unknown) => {
      taglib = undefined // try again next time
      throw err
    }))
const loadParser = () => import('music-metadata')

async function withAudioFile<T>(file: File, edit: (audioFile: AudioFile) => T): Promise<T> {
  const audioFile = await (await loadTaglib()).open(new Uint8Array(await file.arrayBuffer()), { partial: false })
  try {
    if (!audioFile.isValid()) throw new Error('the file is damaged or not in a supported format')
    return edit(audioFile)
  } finally {
    audioFile.dispose()
  }
}

/**
 * Reads the file's tags, for the editor to show.
 *
 * @requirement REQ-TAG-001
 * @see docs/srs/06-tags.md
 */
export function readFileTags(file: File): Promise<PropertyMap> {
  return withAudioFile(file, (audioFile) => audioFile.properties())
}

/** Audio durations of the original and the edited file may differ by this much (seconds). */
const DURATION_TOLERANCE = 0.05

/**
 * Writes `changes` into the file, in its own tag format (ID3v2, MP4 atoms, Vorbis comments). The new file is
 * built in memory and checked first — still audio, same duration, changed tags read back as written — so a
 * bad result never reaches the disk. It is then saved through `createWritable()`, which writes to a temporary
 * file and only replaces the original on `close()`: a failed or interrupted write leaves the original
 * untouched. Tags outside the property map (cover art, unknown frames) are kept by TagLib (spike S2).
 *
 * @requirement REQ-TAG-002
 * @see docs/srs/06-tags.md
 */
export async function writeFileTags(handle: FileSystemFileHandle, file: File, changes: TagChanges): Promise<void> {
  const edited = await withAudioFile(file, (audioFile) => {
    audioFile.setProperties(withChanges(audioFile.properties(), changes))
    if (!audioFile.save()) throw new Error("the tags couldn't be written into the file")
    return audioFile.getFileBuffer()
  })

  const { parseBlob } = await loadParser()
  const [before, after] = await Promise.all([
    parseBlob(file, { duration: true }),
    parseBlob(new Blob([edited as Uint8Array<ArrayBuffer>], { type: file.type }), { duration: true }),
  ])
  const sameAudio =
    !!after.format.codec &&
    Math.abs((after.format.duration ?? NaN) - (before.format.duration ?? NaN)) <= DURATION_TOLERANCE
  if (!sameAudio) throw new Error("the edited file didn't check out as the same audio, so the original was kept")
  const mismatch = mismatchOf(changes, after.common)
  if (mismatch) throw new Error(`the ${mismatch} didn't read back as written, so the original was kept`)

  const writable = await handle.createWritable()
  try {
    await writable.write(edited as Uint8Array<ArrayBuffer>)
    await writable.close()
  } catch (err) {
    await writable.abort().catch(() => {})
    throw err
  }
}
