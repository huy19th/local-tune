import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import type { Page } from '@playwright/test'

export const FIXTURE_LIBRARY = join(import.meta.dirname, '..', '..', 'tests', 'fixtures', 'library')

/** All files under a folder, as POSIX-style paths relative to it. */
export function listFiles(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? listFiles(full, base) : [relative(base, full).split(sep).join('/')]
  })
}

/**
 * Copies a local folder into the page's Origin Private File System under `opfsDirName`.
 *
 * OPFS handles are real FileSystemDirectoryHandle / FileSystemFileHandle objects, so code under test can
 * use them exactly like folders picked with showDirectoryPicker — which Playwright can't drive.
 * Differences from a picked folder: permission is always "granted", and there is no picker or prompt.
 */
export async function copyFolderToOpfs(page: Page, localDir: string, opfsDirName: string): Promise<string[]> {
  const files = listFiles(localDir).map((path) => ({
    path,
    base64: readFileSync(join(localDir, path)).toString('base64'),
  }))

  await page.evaluate(
    async ({ files, opfsDirName }) => {
      const root = await navigator.storage.getDirectory()
      await root.removeEntry(opfsDirName, { recursive: true }).catch(() => {})
      const target = await root.getDirectoryHandle(opfsDirName, { create: true })
      for (const { path, base64 } of files) {
        const parts = path.split('/')
        const fileName = parts.pop()!
        let dir = target
        for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true })
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
        const writable = await (await dir.getFileHandle(fileName, { create: true })).createWritable()
        await writable.write(bytes)
        await writable.close()
      }
    },
    { files, opfsDirName },
  )

  return files.map((f) => f.path)
}
