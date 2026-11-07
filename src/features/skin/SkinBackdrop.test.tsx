import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { writePreference } from '../../app/preferences'
import { COVER_FADE_MS, SkinBackdrop, type CoverUrls } from './SkinBackdrop'
import { FORCED_COLORS_QUERY, REDUCED_TRANSPARENCY_QUERY, SKIN } from './skin'

const skin = () => document.documentElement.dataset.skin

/** Covers by ID; `none` has no cover in the database. */
const loadCover = vi.fn(async (coverId: string) => (coverId === 'none' ? undefined : new Blob([coverId])))

function fakeUrls() {
  let n = 0
  const live = new Set<string>()
  const urls: CoverUrls = {
    create: () => {
      const url = `blob:cover-${++n}`
      live.add(url)
      return url
    },
    revoke: (url) => void live.delete(url),
  }
  return { urls, live }
}

function mockMedia(matching: string[]) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: matching.includes(query),
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia
}

const flush = () => act(async () => {})

describe('REQ-UI-008: skin backdrop', () => {
  beforeEach(() => mockMedia([]))
  afterEach(() => {
    localStorage.clear()
    delete (window as Partial<Window>).matchMedia
    delete document.documentElement.dataset.skin
    vi.useRealTimers()
  })

  it('applies Plain with no backdrop by default', () => {
    const { container } = render(<SkinBackdrop coverId="a" loadCover={loadCover} urls={fakeUrls().urls} />)
    expect(skin()).toBe('plain')
    expect(container).toBeEmptyDOMElement()
  })

  it('follows the preference as it changes', () => {
    const { container } = render(<SkinBackdrop loadCover={loadCover} urls={fakeUrls().urls} />)
    act(() => writePreference(SKIN, 'tinted'))
    expect(skin()).toBe('tinted')
    expect(container).toBeEmptyDOMElement()
    act(() => writePreference(SKIN, 'glass'))
    expect(skin()).toBe('glass')
    expect(container.querySelector('.skin-backdrop-glass')).toBeInTheDocument()
  })

  it('shows the current cover behind the app with Cover', async () => {
    writePreference(SKIN, 'cover')
    const { urls, live } = fakeUrls()
    render(<SkinBackdrop coverId="a" loadCover={loadCover} urls={urls} />)
    await flush()
    expect(skin()).toBe('cover')
    const layer = screen.getByTestId('skin-cover')
    expect(layer.style.backgroundImage).toBe('url("blob:cover-1")')
    expect(live).toEqual(new Set(['blob:cover-1']))
  })

  it.each([
    ['no song is loaded', undefined],
    ['the song has no cover art', 'none'],
  ])('falls back from Cover to Tinted when %s', async (_, coverId) => {
    writePreference(SKIN, 'cover')
    const { container } = render(<SkinBackdrop coverId={coverId} loadCover={loadCover} urls={fakeUrls().urls} />)
    await flush()
    expect(skin()).toBe('tinted')
    expect(container).toBeEmptyDOMElement()
  })

  it('fades to the next cover, then drops and revokes the previous one', async () => {
    vi.useFakeTimers()
    writePreference(SKIN, 'cover')
    const { urls, live } = fakeUrls()
    const { rerender } = render(<SkinBackdrop coverId="a" loadCover={loadCover} urls={urls} />)
    await flush()
    rerender(<SkinBackdrop coverId="b" loadCover={loadCover} urls={urls} />)
    await flush()
    expect(screen.getAllByTestId('skin-cover')).toHaveLength(2)
    act(() => vi.advanceTimersByTime(COVER_FADE_MS))
    expect(screen.getAllByTestId('skin-cover')).toHaveLength(1)
    expect(screen.getByTestId('skin-cover').style.backgroundImage).toBe('url("blob:cover-2")')
    expect(live).toEqual(new Set(['blob:cover-2']))

    // A song without a cover: Tinted, and nothing left behind.
    rerender(<SkinBackdrop coverId="none" loadCover={loadCover} urls={urls} />)
    await flush()
    expect(skin()).toBe('tinted')
    expect(live.size).toBe(0)
  })

  it('revokes the cover when another skin is chosen or the app goes away', async () => {
    writePreference(SKIN, 'cover')
    const { urls, live } = fakeUrls()
    const { unmount } = render(<SkinBackdrop coverId="a" loadCover={loadCover} urls={urls} />)
    await flush()
    act(() => writePreference(SKIN, 'plain'))
    expect(live.size).toBe(0)
    act(() => writePreference(SKIN, 'cover'))
    await flush()
    expect(live.size).toBe(1)
    unmount()
    expect(live.size).toBe(0)
  })

  it.each([REDUCED_TRANSPARENCY_QUERY, FORCED_COLORS_QUERY])('uses Plain for Glass and Cover under %s', async (query) => {
    mockMedia([query])
    writePreference(SKIN, 'cover')
    const { urls, live } = fakeUrls()
    const { container } = render(<SkinBackdrop coverId="a" loadCover={loadCover} urls={urls} />)
    await flush()
    expect(skin()).toBe('plain')
    expect(container).toBeEmptyDOMElement()
    expect(live.size).toBe(0)
    act(() => writePreference(SKIN, 'glass'))
    expect(skin()).toBe('plain')
    act(() => writePreference(SKIN, 'tinted'))
    expect(skin()).toBe('tinted')
  })
})
