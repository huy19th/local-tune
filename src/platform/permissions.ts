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
