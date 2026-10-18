/**
 * Read-permission helpers for stored folder handles.
 *
 * @requirement REQ-SRC-003
 * @see docs/srs/01-source.md
 */

export type AccessState = PermissionState // 'granted' | 'prompt' | 'denied'

export async function queryReadAccess(handle: FileSystemHandle): Promise<AccessState> {
  try {
    return await handle.queryPermission({ mode: 'read' })
  } catch {
    // A handle whose folder was deleted or moved can throw; treat it as needing access.
    return 'prompt'
  }
}

/**
 * Asks the user for read access. Must run inside a user gesture (click); without one the browser
 * throws a SecurityError, which is passed on to the caller.
 */
export async function requestReadAccess(handle: FileSystemHandle): Promise<AccessState> {
  return handle.requestPermission({ mode: 'read' })
}

/**
 * Makes sure the folder can be written, asking the user if needed (tag editing writes files). Call from a
 * click. Resolves to false when the user refuses or the browser won't ask.
 *
 * @requirement REQ-TAG-001
 * @see docs/srs/06-tags.md
 */
export async function ensureWriteAccess(handle: FileSystemHandle): Promise<boolean> {
  try {
    if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') return true
    return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted'
  } catch {
    return false
  }
}
