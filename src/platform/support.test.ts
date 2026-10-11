import { describe, expect, it } from 'vitest'
import { getMissingFeatures, isBrave, isBrowserSupported } from './support'

function fakeWindow(overrides: Record<string, unknown> = {}): Window {
  const chromium = {
    showDirectoryPicker: () => Promise.reject(new Error('not used')),
    FileSystemHandle: class {
      queryPermission() {}
      requestPermission() {}
    },
    FileSystemFileHandle: class {
      createWritable() {}
    },
    indexedDB: {},
  }
  return { ...chromium, ...overrides } as unknown as Window
}

describe('REQ-NFR-001: browser support detection', () => {
  it('accepts a browser with the full File System Access API', () => {
    expect(getMissingFeatures(fakeWindow())).toEqual([])
    expect(isBrowserSupported(fakeWindow())).toBe(true)
  })

  it('rejects a Firefox/Safari-like browser without showDirectoryPicker or permissions', () => {
    const win = fakeWindow({
      showDirectoryPicker: undefined,
      // Firefox and Safari have FileSystemHandle (for OPFS) but no permission methods.
      FileSystemHandle: class {},
      FileSystemFileHandle: class {},
    })
    expect(getMissingFeatures(win)).toEqual([
      'showDirectoryPicker',
      'FileSystemHandle.queryPermission / requestPermission',
      'FileSystemFileHandle.createWritable',
    ])
    expect(isBrowserSupported(win)).toBe(false)
  })

  it('reports a missing IndexedDB', () => {
    expect(getMissingFeatures(fakeWindow({ indexedDB: undefined }))).toEqual(['IndexedDB'])
  })

  it('reports default Brave as missing only showDirectoryPicker', () => {
    // Brave keeps the handle APIs (for OPFS) but disables the folder picker by default.
    expect(getMissingFeatures(fakeWindow({ showDirectoryPicker: undefined }))).toEqual(['showDirectoryPicker'])
  })

  it('detects Brave by navigator.brave', () => {
    expect(isBrave(fakeWindow({ navigator: { brave: { isBrave: async () => true } } }))).toBe(true)
    expect(isBrave(fakeWindow({ navigator: {} }))).toBe(false)
  })

  it('reports jsdom (no File System Access API) as unsupported', () => {
    expect(isBrowserSupported(window)).toBe(false)
  })
})
