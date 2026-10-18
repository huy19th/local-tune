import type { Page } from '@playwright/test'

/**
 * Replaces the parts of the File System Access API that Playwright can't drive:
 *
 * - `showDirectoryPicker()` returns the OPFS folder named by `pickFolder()`, or cancels when none is set.
 * - `queryPermission()` / `requestPermission()` return states set with `setPermission()` /
 *   `setRequestResult()` (OPFS itself always reports "granted"). Like a folder picked for reading,
 *   `readwrite` starts as "prompt"; granting it grants reading too (REQ-TAG-001).
 *
 * Settings live in localStorage, so they survive page reloads. Call before `page.goto()`.
 */
export async function installFsStubs(page: Page) {
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const name = localStorage.getItem('e2e:pick')
      localStorage.removeItem('e2e:pick')
      if (!name) throw new DOMException('The user aborted a request.', 'AbortError')
      return (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true })
    }
    FileSystemHandle.prototype.queryPermission = async function (descriptor) {
      const read = (localStorage.getItem(`e2e:perm:${this.name}`) as PermissionState | null) ?? 'granted'
      if (descriptor?.mode !== 'readwrite' || read !== 'granted') return read
      return (localStorage.getItem(`e2e:perm:${this.name}:readwrite`) as PermissionState | null) ?? 'prompt'
    }
    FileSystemHandle.prototype.requestPermission = async function (descriptor) {
      const result = (localStorage.getItem('e2e:request') as PermissionState | null) ?? 'granted'
      if (descriptor?.mode === 'readwrite') {
        localStorage.setItem(`e2e:perm:${this.name}:readwrite`, result)
        if (result === 'granted') localStorage.setItem(`e2e:perm:${this.name}`, result)
      } else localStorage.setItem(`e2e:perm:${this.name}`, result)
      return result
    }
  })
}

/** The next "Add folder" picks this OPFS folder (created if missing). */
export async function pickFolder(page: Page, name: string) {
  await page.evaluate((n) => localStorage.setItem('e2e:pick', n), name)
}

export async function setPermission(page: Page, folder: string, state: PermissionState) {
  await page.evaluate(([f, s]) => localStorage.setItem(`e2e:perm:${f}`, s), [folder, state] as const)
}

/** What the next permission prompts answer. */
export async function setRequestResult(page: Page, state: PermissionState) {
  await page.evaluate((s) => localStorage.setItem('e2e:request', s), state)
}
