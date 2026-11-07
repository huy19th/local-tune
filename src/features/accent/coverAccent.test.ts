import { readPreference, writePreference } from '../../app/preferences'
import { accentVariants, type AccentVariants, type Theme } from './color'
import {
  ACCENT_FROM_COVER,
  ACCENT_FROM_COVER_ATTR,
  createAccentCache,
  effectiveTheme,
  ON_ACCENT_ATTR,
  startCoverAccent,
  subscribeTheme,
  type CoverAccentDeps,
} from './coverAccent'

const PINK = accentVariants('#e64980')
const TEAL = accentVariants('#20c997')

/** A controllable world: option, current cover and theme, and a cover → accent lookup that resolves on demand. */
function setup(accents: Record<string, AccentVariants | null> = { pink: PINK, teal: TEAL }) {
  const root = document.createElement('html')
  const state = { enabled: true, coverId: undefined as string | undefined, theme: 'light' as Theme }
  const listeners = new Set<() => void>()
  const themeListeners = new Set<() => void>()
  const pending: (() => void)[] = []
  const deps: CoverAccentDeps = {
    root,
    enabled: () => state.enabled,
    currentCoverId: () => state.coverId,
    subscribe: (l) => (listeners.add(l), () => listeners.delete(l)),
    accentFor: (id) => new Promise((resolve) => pending.push(() => resolve(accents[id] ?? null))),
    theme: () => state.theme,
    subscribeTheme: (l) => (themeListeners.add(l), () => themeListeners.delete(l)),
  }
  const change = (patch: Partial<typeof state>) => {
    Object.assign(state, patch)
    if ('theme' in patch) themeListeners.forEach((l) => l())
    else listeners.forEach((l) => l())
  }
  /** Lets every pending accent lookup finish. */
  const settle = async () => {
    pending.splice(0).forEach((resolve) => resolve())
    await new Promise((r) => setTimeout(r, 0))
  }
  const accent = () => root.style.getPropertyValue('--accent')
  const onAccent = () => root.style.getPropertyValue('--on-accent')
  return { root, deps, change, settle, accent, onAccent, listeners, themeListeners }
}

describe('REQ-UI-007: accent from the cover art', () => {
  it('is off by default', () => {
    expect(readPreference(ACCENT_FROM_COVER)).toBe(false)
    writePreference(ACCENT_FROM_COVER, true)
    expect(localStorage.getItem('local-tune:accent-from-cover')).toBe('true')
    writePreference(ACCENT_FROM_COVER, false)
  })

  it('sets the accent of the current song’s cover for the theme in effect, and follows song and theme changes', async () => {
    const w = setup()
    w.change({ coverId: 'pink' })
    startCoverAccent(w.deps)
    expect(w.root.hasAttribute(ACCENT_FROM_COVER_ATTR)).toBe(true)
    expect(w.accent()).toBe('') // not known yet: the theme's accent meanwhile
    await w.settle()
    expect(w.accent()).toBe(PINK.light.accent)
    expect(w.onAccent()).toBe(PINK.light.onAccent)
    expect(w.root.getAttribute(ON_ACCENT_ATTR)).toBe('light')

    w.change({ theme: 'dark' })
    expect(w.accent()).toBe(PINK.dark.accent)
    expect(w.onAccent()).toBe(PINK.dark.onAccent)
    expect(w.root.getAttribute(ON_ACCENT_ATTR)).toBe('dark')

    // The next song: the previous accent stays until the new one is known, then changes over.
    w.change({ coverId: 'teal' })
    expect(w.accent()).toBe(PINK.dark.accent)
    await w.settle()
    expect(w.accent()).toBe(TEAL.dark.accent)
  })

  it('goes back to the theme’s accent without a cover, with no song, or with the option off', async () => {
    const w = setup()
    w.change({ coverId: 'pink' })
    startCoverAccent(w.deps)
    await w.settle()
    expect(w.accent()).toBe(PINK.light.accent)

    w.change({ coverId: undefined }) // a song without cover art, or none
    expect(w.accent()).toBe('')
    expect(w.onAccent()).toBe('')
    expect(w.root.hasAttribute(ON_ACCENT_ATTR)).toBe(false)

    w.change({ coverId: 'pink' })
    await w.settle()
    expect(w.accent()).toBe(PINK.light.accent)
    w.change({ enabled: false })
    expect(w.accent()).toBe('')
    expect(w.root.hasAttribute(ACCENT_FROM_COVER_ATTR)).toBe(false)
  })

  it('uses the theme’s accent for a grey or unreadable cover', async () => {
    const w = setup({ grey: null })
    w.change({ coverId: 'grey' })
    startCoverAccent(w.deps)
    await w.settle()
    expect(w.accent()).toBe('')
  })

  it('does nothing with the option off', async () => {
    const w = setup()
    w.change({ enabled: false, coverId: 'pink' })
    startCoverAccent(w.deps)
    await w.settle()
    expect(w.accent()).toBe('')
    expect(w.root.hasAttribute(ACCENT_FROM_COVER_ATTR)).toBe(false)
  })

  it('ignores an accent that arrives after the song has changed again', async () => {
    const w = setup()
    startCoverAccent(w.deps)
    w.change({ coverId: 'pink' })
    w.change({ coverId: undefined })
    await w.settle()
    expect(w.accent()).toBe('')
  })

  it('stops listening and restores the theme’s accent when stopped', async () => {
    const w = setup()
    w.change({ coverId: 'pink' })
    const stop = startCoverAccent(w.deps)
    await w.settle()
    stop()
    expect(w.accent()).toBe('')
    expect(w.root.hasAttribute(ACCENT_FROM_COVER_ATTR)).toBe(false)
    expect(w.listeners.size).toBe(0)
    expect(w.themeListeners.size).toBe(0)
  })
})

describe('REQ-UI-007: accent cache', () => {
  it('works out each cover’s accent once, and gives nothing for a missing cover', async () => {
    const blob = new Blob(['x'])
    const load = vi.fn(async (id: string) => (id === 'gone' ? undefined : blob))
    const extract = vi.fn(async () => PINK)
    const accentFor = createAccentCache({ load, extract })
    expect(await accentFor('a')).toBe(PINK)
    expect(await accentFor('a')).toBe(PINK)
    expect(await accentFor('gone')).toBeNull()
    expect(load).toHaveBeenCalledTimes(2)
    expect(extract).toHaveBeenCalledTimes(1)
  })

  it('gives nothing when the cover can’t be read', async () => {
    const accentFor = createAccentCache({
      load: async () => new Blob(['x']),
      extract: async () => {
        throw new Error('decode failed')
      },
    })
    expect(await accentFor('a')).toBeNull()
  })
})

describe('REQ-UI-007: theme in effect', () => {
  const setDark = (dark: boolean) => {
    const listeners = new Set<() => void>()
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: dark, addEventListener: (_: string, l: () => void) => listeners.add(l), removeEventListener: (_: string, l: () => void) => listeners.delete(l) })),
    )
    return listeners
  }
  afterEach(() => vi.unstubAllGlobals())

  it('follows an explicit theme on <html>, else the system', () => {
    const root = document.createElement('html')
    setDark(true)
    expect(effectiveTheme(root)).toBe('dark')
    setDark(false)
    expect(effectiveTheme(root)).toBe('light')
    root.dataset.theme = 'dark'
    expect(effectiveTheme(root)).toBe('dark')
    root.dataset.theme = 'light'
    setDark(true)
    expect(effectiveTheme(root)).toBe('light')
  })

  it('reports system theme changes and theme attribute changes, not its own style changes', async () => {
    const media = setDark(false)
    const root = document.createElement('html')
    const listener = vi.fn()
    const stop = subscribeTheme(listener, root)
    expect(media.size).toBe(1)
    media.forEach((l) => l())
    expect(listener).toHaveBeenCalledTimes(1)
    root.dataset.theme = 'dark'
    root.style.setProperty('--accent', '#123456')
    await new Promise((r) => setTimeout(r, 0)) // MutationObserver callbacks are microtasks
    expect(listener).toHaveBeenCalledTimes(2)
    stop()
    expect(media.size).toBe(0)
  })
})
