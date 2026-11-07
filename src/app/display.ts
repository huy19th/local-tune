import { useMemo } from 'react'
import { choicePreference, readPreference, subscribePreferences, usePreference } from './preferences'

/**
 * Text size and list density (Settings → Appearance), applied as `data-text-size` and `data-density` on
 * `<html>`. The inline script in `index.html` sets the same attributes from the same `localStorage` keys before
 * the first paint; `startDisplayPreferences()` keeps them up to date afterwards.
 *
 * Text size scales the root font size (`src/ui/display.css`), and the app's sizes are in `rem`, so text and the
 * controls around it grow together. Lists that are drawn in JavaScript (virtualized song lists and card grids)
 * take their row heights from `songRowMetrics()` / `cardGridMetrics()`, in `rem` too, so they follow both
 * options without a reload.
 *
 * @requirement REQ-UI-006
 * @see docs/srs/07-ui.md
 */

export const TEXT_SIZES = ['normal', 'large', 'larger'] as const
export type TextSize = (typeof TEXT_SIZES)[number]
export const TEXT_SIZE = choicePreference('text-size', TEXT_SIZES, 'normal')

export const DENSITIES = ['comfortable', 'compact'] as const
export type Density = (typeof DENSITIES)[number]
export const DENSITY = choicePreference('density', DENSITIES, 'comfortable')

/** Root font size of each text size, relative to the browser's own (keep in step with `display.css`). */
export const TEXT_SCALE: Record<TextSize, number> = { normal: 1, large: 1.125, larger: 1.25 }

/** Sets the attributes the stylesheet and the inline script in `index.html` use. */
export function applyDisplayPreferences(root: HTMLElement = document.documentElement) {
  root.dataset.textSize = readPreference(TEXT_SIZE)
  root.dataset.density = readPreference(DENSITY)
}

/**
 * Applies the options now and whenever they change. Call it once, before the app renders: its listener then
 * runs before any component's, so components that measure the root font size see the new one.
 */
export function startDisplayPreferences(): () => void {
  applyDisplayPreferences()
  return subscribePreferences(() => applyDisplayPreferences())
}

/** Height of a song-list row and of the cover in it, in rem (comfortable: 68px and 45px at 16px). */
const SONG_ROW = {
  comfortable: { row: 4.25, cover: 2.8125 },
  compact: { row: 3, cover: 2.25 },
} satisfies Record<Density, { row: number; cover: number }>

export interface SongRowMetrics {
  /** Row height in px. */
  rowHeight: number
  /** Cover size in px. */
  coverSize: number
}

/** Song-list row sizes in px for a density and root font size (px per rem). */
export function songRowMetrics(density: Density, remPx: number): SongRowMetrics {
  const { row, cover } = SONG_ROW[density]
  return { rowHeight: Math.round(row * remPx), coverSize: Math.round(cover * remPx) }
}

export interface CardGridMetrics {
  /** Smallest card width in px. */
  minCardWidth: number
  /** Space between cards, both ways, in px. */
  gap: number
  /** Height of the text under a card's cover in px. */
  textHeight: number
}

/** Card-grid sizes in px: covers stay pictures (px), the text under them follows the text size (rem). */
export function cardGridMetrics(density: Density, remPx: number): CardGridMetrics {
  const compact = density === 'compact'
  return {
    minCardWidth: compact ? 132 : 160,
    gap: compact ? 12 : 20,
    // Two lines of text and the space between them (52px at 16px).
    textHeight: Math.round(3.25 * remPx),
  }
}

/**
 * Pixels per rem: the root font size as the browser computed it (it also follows the browser's own font-size
 * setting), or the text size's share of 16px where nothing is computed (tests).
 */
export function rootFontSize(textSize: TextSize = readPreference(TEXT_SIZE)): number {
  const computed = parseFloat(getComputedStyle(document.documentElement).fontSize)
  return Number.isFinite(computed) && computed > 0 ? computed : 16 * TEXT_SCALE[textSize]
}

/** The current density and px per rem; re-renders when either option changes. */
export function useDisplayMetrics(): { density: Density; remPx: number } {
  const [textSize] = usePreference(TEXT_SIZE)
  const [density] = usePreference(DENSITY)
  // Measured again when the text size changes; `startDisplayPreferences()` has applied it by then.
  const remPx = useMemo(() => rootFontSize(textSize), [textSize])
  return { density, remPx }
}
