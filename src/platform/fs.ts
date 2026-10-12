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
