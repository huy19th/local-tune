/**
 * Opens a file inside a folder by its relative path ("Album/01 - Song.mp3").
 * Throws NotFoundError when it was moved or deleted, NotAllowedError without permission.
 *
 * @requirement REQ-PLAY-001
 * @see docs/srs/03-playback.md
 */
export async function getFileAt(dir: FileSystemDirectoryHandle, relPath: string): Promise<File> {
  return (await getFileHandleAt(dir, relPath)).getFile()
}

/**
 * The handle of a file inside a folder by its relative path, to write it. Throws like `getFileAt()`.
 *
 * @requirement REQ-TAG-002
 * @see docs/srs/06-tags.md
 */
export async function getFileHandleAt(dir: FileSystemDirectoryHandle, relPath: string): Promise<FileSystemFileHandle> {
  const parts = relPath.split('/')
  const fileName = parts.pop()!
  let current = dir
  for (const part of parts) current = await current.getDirectoryHandle(part)
  return current.getFileHandle(fileName)
}

/**
 * Opens the native folder picker. Resolves to null when the user cancels.
 *
 * @requirement REQ-SRC-001
 * @see docs/srs/01-source.md
 */
export async function pickDirectory(): Promise<FileSystemDirectoryHandle | null> {
  try {
    // `id` makes the picker reopen in the last folder used for music sources.
    return await window.showDirectoryPicker({ id: 'music-source', mode: 'read', startIn: 'music' })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null
    throw err
  }
}
