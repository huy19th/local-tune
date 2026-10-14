import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SIDEBAR_STORAGE_KEY, useSidebarCollapsed } from './sidebar'

/** Fake `matchMedia` whose match can be flipped, firing `change` like a window resize. */
function installMatchMedia(initiallyNarrow: boolean) {
  const listeners = new Set<() => void>()
  const media = {
    matches: initiallyNarrow,
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  }
  window.matchMedia = vi.fn(() => media as unknown as MediaQueryList)
  return (narrow: boolean) => {
    media.matches = narrow
    listeners.forEach((l) => l())
  }
}

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
  delete (window as Partial<Window>).matchMedia
})

describe('REQ-UI-001: collapsible sidebar', () => {
  it('starts expanded and saves the choice when toggled', () => {
    installMatchMedia(false)
    const { result } = renderHook(() => useSidebarCollapsed())
    expect(result.current[0]).toBe(false)

    act(() => result.current[1]())
    expect(result.current[0]).toBe(true)
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('true')

    act(() => result.current[1]())
    expect(result.current[0]).toBe(false)
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('false')
  })

  it('restores the saved choice', () => {
    installMatchMedia(false)
    localStorage.setItem(SIDEBAR_STORAGE_KEY, 'true')
    const { result } = renderHook(() => useSidebarCollapsed())
    expect(result.current[0]).toBe(true)
  })

  it('starts expanded when storage is unavailable', () => {
    installMatchMedia(false)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const { result } = renderHook(() => useSidebarCollapsed())
    expect(result.current[0]).toBe(false)
    act(() => result.current[1]())
    expect(result.current[0]).toBe(true)
  })

  it('collapses in a narrow window without saving, and the manual toggle there is temporary', () => {
    const resize = installMatchMedia(true)
    const { result } = renderHook(() => useSidebarCollapsed())
    expect(result.current[0]).toBe(true)

    act(() => result.current[1]())
    expect(result.current[0]).toBe(false)
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBeNull()

    // Widening goes back to the saved choice (expanded); narrowing again collapses.
    act(() => resize(false))
    expect(result.current[0]).toBe(false)
    act(() => resize(true))
    expect(result.current[0]).toBe(true)
  })

  it('uses the saved choice again when the window gets wide', () => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, 'true')
    const resize = installMatchMedia(false)
    const { result } = renderHook(() => useSidebarCollapsed())
    act(() => resize(true))
    act(() => result.current[1]())
    expect(result.current[0]).toBe(false)
    act(() => resize(false))
    expect(result.current[0]).toBe(true)
  })
})
