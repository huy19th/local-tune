import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  booleanPreference,
  choicePreference,
  readPreference,
  usePreference,
  writePreference,
} from './preferences'

const theme = choicePreference('test-theme', ['system', 'light', 'dark'], 'system')
const flag = booleanPreference('test-flag', false)

function blockStorage() {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked')
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('REQ-UI-004: per-device preferences', () => {
  it('stores values as plain strings under a local-tune key', () => {
    expect(theme.key).toBe('local-tune:test-theme')
    writePreference(theme, 'dark')
    writePreference(flag, true)
    expect(localStorage.getItem('local-tune:test-theme')).toBe('dark')
    expect(localStorage.getItem('local-tune:test-flag')).toBe('true')
    expect(readPreference(theme)).toBe('dark')
    expect(readPreference(flag)).toBe(true)
  })

  it('gives the default when nothing is stored or the stored value is invalid', () => {
    expect(readPreference(theme)).toBe('system')
    expect(readPreference(flag)).toBe(false)
    localStorage.setItem(theme.key, 'purple')
    localStorage.setItem(flag.key, 'yes')
    expect(readPreference(theme)).toBe('system')
    expect(readPreference(flag)).toBe(false)
  })

  it('keeps working for the session when storage is unavailable, then falls back to the default', () => {
    blockStorage()
    expect(readPreference(theme)).toBe('system')
    expect(() => writePreference(theme, 'light')).not.toThrow()
    expect(readPreference(theme)).toBe('light')

    // A reload starts with an empty memory: the default again.
    vi.resetModules()
    return import('./preferences').then((fresh) => {
      expect(fresh.readPreference(theme)).toBe('system')
    })
  })

  it('keeps an unsaved value over an older stored one', () => {
    localStorage.setItem(theme.key, 'dark')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    writePreference(theme, 'light')
    expect(readPreference(theme)).toBe('light')
  })

  it('usePreference reads, writes and re-renders every user of the preference', () => {
    const a = renderHook(() => usePreference(theme))
    const b = renderHook(() => usePreference(theme))
    expect(a.result.current[0]).toBe('system')

    act(() => a.result.current[1]('dark'))
    expect(a.result.current[0]).toBe('dark')
    expect(b.result.current[0]).toBe('dark')
    expect(localStorage.getItem(theme.key)).toBe('dark')
  })

  it('usePreference follows changes made in another tab', () => {
    const { result } = renderHook(() => usePreference(flag))
    expect(result.current[0]).toBe(false)
    act(() => {
      localStorage.setItem(flag.key, 'true')
      window.dispatchEvent(new StorageEvent('storage', { key: flag.key }))
    })
    expect(result.current[0]).toBe(true)
  })

  it('usePreference works when storage is unavailable', () => {
    blockStorage()
    const { result } = renderHook(() => usePreference(flag))
    expect(result.current[0]).toBe(false)
    act(() => result.current[1](true))
    expect(result.current[0]).toBe(true)
  })
})
