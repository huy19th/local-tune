import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { navigationStore, SETTINGS_VIEW, VIEWS } from './navigation'
import { useIsPhone } from './phone'
import { TabBar } from './TabBar'
import { currentTab, MORE_VIEWS, TAB_VIEWS } from './tabs'

/** Fake `matchMedia` whose match can be flipped, firing `change` like a window resize. */
function installMatchMedia(initiallyPhone: boolean) {
  const listeners = new Set<() => void>()
  const media = {
    matches: initiallyPhone,
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  }
  window.matchMedia = vi.fn(() => media as unknown as MediaQueryList)
  return (phone: boolean) => {
    media.matches = phone
    listeners.forEach((l) => l())
  }
}

afterEach(() => {
  delete (window as Partial<Window>).matchMedia
  navigationStore.setState({ route: null, history: [], forward: [] })
})

describe('REQ-UI-012: mobile layout with a bottom tab bar', () => {
  it('follows the phone breakpoint', () => {
    const resize = installMatchMedia(false)
    const { result } = renderHook(() => useIsPhone())
    expect(result.current).toBe(false)
    act(() => resize(true))
    expect(result.current).toBe(true)
    expect(window.matchMedia).toHaveBeenCalledWith('(max-width: 640px)')
  })

  it('is not a phone without matchMedia', () => {
    const { result } = renderHook(() => useIsPhone())
    expect(result.current).toBe(false)
  })

  it('reaches every sidebar page through the tabs and "More"', () => {
    expect([...TAB_VIEWS, ...MORE_VIEWS].sort()).toEqual([...VIEWS, SETTINGS_VIEW].sort())
  })

  it('marks the tab of the current page, "More" for its pages, and the view of a detail page', () => {
    expect(currentTab(null)).toBeNull()
    expect(currentTab({ view: 'Songs' })).toBe('Songs')
    expect(currentTab({ view: 'Albums', albumKey: 'a' })).toBe('Albums')
    expect(currentTab({ view: 'Playlists', playlistId: 'p' })).toBe('Playlists')
    expect(currentTab({ view: 'Favorites' })).toBe('More')
    expect(currentTab({ view: 'Sources' })).toBe('More')
    expect(currentTab({ view: 'Settings' })).toBe('More')
  })

  it('navigates with the tabs and the "More" menu', () => {
    navigationStore.getState().show('Songs')
    render(<TabBar />)
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('button', { name: 'Songs' })).toHaveAttribute('aria-current', 'page')

    fireEvent.click(within(nav).getByRole('button', { name: 'Albums' }))
    expect(navigationStore.getState().route).toEqual({ view: 'Albums' })
    expect(within(nav).getByRole('button', { name: 'Albums' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('button', { name: 'Songs' })).not.toHaveAttribute('aria-current')

    const more = within(nav).getByRole('button', { name: 'More' })
    expect(more).toHaveAttribute('aria-haspopup', 'menu')
    fireEvent.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    const menu = screen.getByRole('menu', { name: 'More pages' })
    expect(within(menu).getAllByRole('menuitem').map((i) => i.textContent?.trim())).toEqual(['Favorites', 'Sources', 'Settings'])

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Settings' }))
    expect(navigationStore.getState().route).toEqual({ view: 'Settings' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(more).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('button', { name: 'Albums' })).not.toHaveAttribute('aria-current')

    fireEvent.click(more)
    expect(screen.getByRole('menuitem', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
  })
})
