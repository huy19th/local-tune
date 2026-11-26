import { lrcTimestamp } from './lrc'

/**
 * Where a song's lyrics come from: the file's lyrics tag, else a `.lrc` file with the same name next to it.
 * Read when needed, not stored in the library index.
 *
 * @requirement REQ-LYR-001
 * @see docs/srs/08-lyrics.md
 */

/** A tag value as music-metadata gives it in `native`. */
interface NativeTag {
  id: string
  value: unknown
}

interface SyncedText {
  timeStampFormat?: number
  syncText?: { text: string; timestamp?: number }[]
}

/** ID3v2 SYLT with millisecond timestamps (format 2), as LRC text. */
function syltAsLrc(value: SyncedText): string | null {
  if (value.timeStampFormat !== 2 || !value.syncText?.length) return null
  return value.syncText.map((s) => `${lrcTimestamp((s.timestamp ?? 0) / 1000)}${s.text.trim()}`).join('\n')
}

const textOf = (value: unknown): string | null => {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && typeof (value as { text?: unknown }).text === 'string') {
    return (value as { text: string }).text
  }
  return null
}

/**
 * The raw lyrics text in a file's tags, as written (LRC timestamps kept): ID3v2 `USLT` (else a `SYLT` in
 * milliseconds), Vorbis `LYRICS` / `UNSYNCEDLYRICS`, MP4 `©lyr`. The first non-empty one; null when there is none.
 */
export function lyricsFromNativeTags(native: Record<string, NativeTag[]>): string | null {
  const tags = Object.values(native).flat()
  for (const id of ['USLT', 'ULT', 'LYRICS', 'UNSYNCEDLYRICS', '©lyr']) {
    for (const tag of tags) {
      if (tag.id !== id) continue
      const text = textOf(tag.value)
      if (text?.trim()) return text
    }
  }
  for (const tag of tags) {
    if (tag.id !== 'SYLT' && tag.id !== 'SLT') continue
    const lrc = syltAsLrc(tag.value as SyncedText)
    if (lrc) return lrc
  }
  return null
}

/** The lyrics in an audio file's tags; null when there are none. */
export async function readTagLyrics(file: Blob): Promise<string | null> {
  const { parseBlob } = await import('music-metadata')
  const metadata = await parseBlob(file, { skipCovers: true, duration: false })
  return lyricsFromNativeTags(metadata.native as Record<string, NativeTag[]>)
}

/** `Album/Song.mp3` → `Song`. */
const baseName = (relPath: string) => {
  const name = relPath.slice(relPath.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

/** The text of the `.lrc` file with the song's name in its folder (case-insensitive), read as UTF-8; null when there is none. */
export async function readSidecarLyrics(root: FileSystemDirectoryHandle, relPath: string): Promise<string | null> {
  const parts = relPath.split('/')
  parts.pop()
  let dir = root
  for (const part of parts) dir = await dir.getDirectoryHandle(part)
  const wanted = `${baseName(relPath)}.lrc`.toLowerCase()
  for await (const entry of dir.values()) {
    if (entry.kind === 'file' && entry.name.toLowerCase() === wanted) {
      const text = await (await (entry as FileSystemFileHandle).getFile()).text()
      return text.replace(/^\uFEFF/, '').trim() ? text.replace(/^\uFEFF/, '') : null
    }
  }
  return null
}

/** The song's lyrics: from its tags, else from a `.lrc` file next to it; null when there are none. */
export async function readSongLyrics(root: FileSystemDirectoryHandle, relPath: string, file: Blob): Promise<string | null> {
  return (await readTagLyrics(file)) ?? (await readSidecarLyrics(root, relPath))
}
