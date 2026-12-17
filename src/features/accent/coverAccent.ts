import { booleanPreference, readPreference, subscribePreferences } from '../../app/preferences'
import { db } from '../../db/schema'
import { libraryStore } from '../library/store'
import { playerStore } from '../player/player'
import { accentVariants, pickCoverColor, type AccentVariants, type Rgb, type Theme } from './color'

/**
 * Accent color from the cover art: while the option is on and the current song has a cover, the `--accent` token
 * (and `--on-accent`, the color of text and icons on it) is set inline on `<html>`, overriding the theme's value
 * from `src/ui/styles.css`. Without a cover, with no song, or with the option off, both are removed and the
 * theme's accent is back.
 *
 * The color is worked out from the cover drawn small on a canvas, after the song has started (in idle time), and
 * kept per cover for the session, so it never delays playback.
 *
 * @requirement REQ-UI-007
 * @see docs/srs/07-ui.md
 */

export const ACCENT_FROM_COVER = booleanPreference('accent-from-cover', false)

/** Set on `<html>` while the option is on: enables the color transition (`coverAccent.css`). */
export const ACCENT_FROM_COVER_ATTR = 'data-accent-from-cover'
/** `light` or `dark` while a cover accent is applied: which `--on-accent` is in use, for styles that need it. */
export const ON_ACCENT_ATTR = 'data-on-accent'

/** Side of the square the cover is drawn at: enough for its main color, cheap to read back. */
const SAMPLE_SIZE = 32

/** A cover's main color, adjusted for both themes; `null` when the cover is grey or can't be read. */
export async function extractAccent(blob: Blob): Promise<AccentVariants | null> {
  const color = await extractCoverColor(blob)
  return color && accentVariants(color)
}

/** A cover's main color (`pickCoverColor()`); `null` when the cover is grey or can't be read. */
export async function extractCoverColor(blob: Blob): Promise<Rgb | null> {
  try {
    const bitmap = await createImageBitmap(blob, { resizeWidth: SAMPLE_SIZE, resizeHeight: SAMPLE_SIZE, resizeQuality: 'low' })
    try {
      const canvas =
        typeof OffscreenCanvas !== 'undefined'
          ? new OffscreenCanvas(SAMPLE_SIZE, SAMPLE_SIZE)
          : Object.assign(document.createElement('canvas'), { width: SAMPLE_SIZE, height: SAMPLE_SIZE })
      const ctx = canvas.getContext('2d', { willReadFrequently: true }) as
        | OffscreenCanvasRenderingContext2D
        | CanvasRenderingContext2D
        | null
      if (!ctx) return null
      ctx.drawImage(bitmap, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
      return pickCoverColor(ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data)
    } finally {
      bitmap.close()
    }
  } catch {
    return null
  }
}

/** Runs `task` when the browser is idle (soon at the latest), off the path of starting the song. */
export function whenIdle<T>(task: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => task().then(resolve, reject)
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 500 })
    else setTimeout(run, 0)
  })
}

/**
 * The accent of each cover, worked out once per cover for the session. `load` gives the cover's image (or
 * `undefined` when it's gone) and `extract` its accent; both are replaceable for tests.
 */
export function createAccentCache({
  load = async (coverId: string) => (await db.covers.get(coverId))?.blob,
  extract = extractAccent,
}: {
  load?: (coverId: string) => Promise<Blob | undefined>
  extract?: (blob: Blob) => Promise<AccentVariants | null>
} = {}) {
  const cache = new Map<string, Promise<AccentVariants | null>>()
  return (coverId: string): Promise<AccentVariants | null> => {
    let accent = cache.get(coverId)
    if (!accent) {
      accent = whenIdle(async () => {
        const blob = await load(coverId)
        return blob ? extract(blob) : null
      }).catch(() => null)
      cache.set(coverId, accent)
    }
    return accent
  }
}

/**
 * The theme in effect: an explicit `data-theme` on `<html>` (the theme choice, `REQ-UI-005`), else a single
 * computed `color-scheme`, else the system's.
 */
export function effectiveTheme(root: HTMLElement = document.documentElement): Theme {
  const chosen = root.dataset.theme
  if (chosen === 'light' || chosen === 'dark') return chosen
  const scheme = getComputedStyle(root).colorScheme?.trim()
  if (scheme === 'light' || scheme === 'dark') return scheme
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Calls `listener` when the effective theme may have changed: system theme, or the theme attributes on `<html>`. */
export function subscribeTheme(listener: () => void, root: HTMLElement = document.documentElement): () => void {
  const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
  media?.addEventListener('change', listener)
  const observer = new MutationObserver(listener)
  observer.observe(root, { attributes: true, attributeFilter: ['data-theme', 'class'] })
  return () => {
    media?.removeEventListener('change', listener)
    observer.disconnect()
  }
}

export interface CoverAccentDeps {
  root: HTMLElement
  enabled(): boolean
  /** The cover of the song that is playing (or paused), if it has one. */
  currentCoverId(): string | undefined
  /** Calls `listener` when the option, the current song or the library changes. */
  subscribe(listener: () => void): () => void
  accentFor(coverId: string): Promise<AccentVariants | null>
  theme(): Theme
  subscribeTheme(listener: () => void): () => void
}

function defaultDeps(): CoverAccentDeps {
  const root = document.documentElement
  return {
    root,
    enabled: () => readPreference(ACCENT_FROM_COVER),
    currentCoverId: () => {
      const { index, queue } = playerStore.getState()
      const songId = index >= 0 ? queue[index] : undefined
      return songId ? libraryStore.getState().songById.get(songId)?.coverId : undefined
    },
    subscribe: (listener) => {
      const stops = [subscribePreferences(listener), playerStore.subscribe(listener), libraryStore.subscribe(listener)]
      return () => stops.forEach((stop) => stop())
    },
    accentFor: createAccentCache(),
    theme: () => effectiveTheme(root),
    subscribeTheme: (listener) => subscribeTheme(listener, root),
  }
}

/** Keeps the accent on `<html>` in step with the option, the current song's cover and the theme. Returns a stop function. */
export function startCoverAccent(deps: CoverAccentDeps = defaultDeps()): () => void {
  const { root } = deps
  /** The cover whose accent is shown, or being worked out. */
  let coverId: string | undefined
  let accent: AccentVariants | null = null

  const paint = () => {
    if (!accent) {
      root.style.removeProperty('--accent')
      root.style.removeProperty('--on-accent')
      root.removeAttribute(ON_ACCENT_ATTR)
      return
    }
    const theme = deps.theme()
    root.style.setProperty('--accent', accent[theme].accent)
    root.style.setProperty('--on-accent', accent[theme].onAccent)
    root.setAttribute(ON_ACCENT_ATTR, theme === 'light' ? 'light' : 'dark')
  }

  const update = () => {
    const on = deps.enabled()
    root.toggleAttribute(ACCENT_FROM_COVER_ATTR, on)
    const next = on ? deps.currentCoverId() : undefined
    if (next === coverId) return
    coverId = next
    if (!next) {
      accent = null
      paint()
      return
    }
    // Keep the previous cover's accent until this one is known, then change over (with the transition).
    void deps.accentFor(next).then((found) => {
      if (coverId !== next) return
      accent = found
      paint()
    })
  }

  const stopSubscription = deps.subscribe(update)
  const stopTheme = deps.subscribeTheme(paint)
  update()
  return () => {
    stopSubscription()
    stopTheme()
    coverId = undefined
    accent = null
    paint()
    root.removeAttribute(ACCENT_FROM_COVER_ATTR)
  }
}
