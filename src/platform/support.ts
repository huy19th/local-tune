/**
 * Browser feature detection. Local Tune needs the File System Access API, which only desktop
 * Chromium browsers have; everything else gets the unsupported-browser screen.
 *
 * @requirement REQ-NFR-001
 * @see docs/srs/nfr.md
 */

type FsWindow = Window & {
  FileSystemHandle?: typeof FileSystemHandle
  FileSystemFileHandle?: typeof FileSystemFileHandle
}

export interface RequiredFeature {
  name: string
  available: (win: FsWindow) => boolean
}

export const REQUIRED_FEATURES: readonly RequiredFeature[] = [
  { name: 'showDirectoryPicker', available: (win) => typeof win.showDirectoryPicker === 'function' },
  {
    name: 'FileSystemHandle.queryPermission / requestPermission',
    available: (win) => {
      const proto = win.FileSystemHandle?.prototype
      return typeof proto?.queryPermission === 'function' && typeof proto.requestPermission === 'function'
    },
  },
  {
    name: 'FileSystemFileHandle.createWritable',
    available: (win) => typeof win.FileSystemFileHandle?.prototype.createWritable === 'function',
  },
  { name: 'IndexedDB', available: (win) => typeof win.indexedDB !== 'undefined' },
]

/** Names of the required features this browser is missing; empty when the app can run. */
export function getMissingFeatures(win: Window = window): string[] {
  return REQUIRED_FEATURES.filter((feature) => !feature.available(win)).map((feature) => feature.name)
}

export function isBrowserSupported(win: Window = window): boolean {
  return getMissingFeatures(win).length === 0
}

export const SUPPORTED_BROWSERS = ['Google Chrome', 'Microsoft Edge', 'Opera'] as const

/**
 * Brave is Chromium-based but disables the File System Access API by default (only
 * `showDirectoryPicker` is missing). Users can turn it on with this flag.
 */
export const BRAVE_FLAG = 'brave://flags/#file-system-access-api'

export function isBrave(win: Window = window): boolean {
  return 'brave' in win.navigator
}
