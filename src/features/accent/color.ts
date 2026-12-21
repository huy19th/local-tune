/**
 * Color math for the accent color taken from the cover art: WCAG contrast, picking a cover's main color from its
 * pixels, and adjusting that color so it stays readable in the light and the dark theme. Pure functions, no DOM.
 *
 * @requirement REQ-UI-007
 * @see docs/srs/07-ui.md
 */

/** An sRGB color, each channel 0–255. */
export interface Rgb {
  r: number
  g: number
  b: number
}

export type Theme = 'light' | 'dark'

/** The accent of one theme, and the color of text and icons drawn on it (e.g. a primary button's label). */
export interface AccentPair {
  accent: string
  onAccent: string
}

export type AccentVariants = Record<Theme, AccentPair>

/** WCAG AA for normal text. The accent is used as text (links, the current song's title), so 3:1 isn't enough. */
export const AA_CONTRAST = 4.5

/**
 * The surfaces the accent is drawn on and next to, per theme (the page first): keep in sync with `--bg`, `--surface`,
 * and `--row-hover` / `--row-selected` drawn over the page (REQ-UI-014), in
 * `src/ui/styles.css`. `onAccent` is the color of text and icons on the accent: white on the dark accents of the
 * light theme (as today), the page background on the light accents of the dark theme, since no color is both light
 * enough to read on a dark page and dark enough to carry white text.
 */
export const THEME_COLORS: Record<Theme, { backgrounds: readonly string[]; onAccent: string }> = {
  light: { backgrounds: ['#ffffff', '#f5f5f5', '#f2f2f2', '#e6e6e6'], onAccent: '#ffffff' },
  dark: { backgrounds: ['#121212', '#1c1c1c', '#2a2a2a', '#3f3f3f'], onAccent: '#121212' },
}


export function parseHex(hex: string): Rgb {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) throw new Error(`Not a hex color: ${hex}`)
  let digits = m[1]!
  if (digits.length === 3) digits = [...digits].map((d) => d + d).join('')
  const n = parseInt(digits, 16)
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff }
}

export function toHex({ r, g, b }: Rgb): string {
  const channel = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')
  return `#${channel(r)}${channel(g)}${channel(b)}`
}

const asRgb = (color: Rgb | string): Rgb => (typeof color === 'string' ? parseHex(color) : color)

/** WCAG 2 relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(color: Rgb | string): number {
  const { r, g, b } = asRgb(color)
  const linear = (v: number) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

/** WCAG 2 contrast ratio, 1 to 21. */
export function contrastRatio(a: Rgb | string, b: Rgb | string): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** `color-mix(in srgb, a weight, b)`: `weight` of `a`, the rest of `b`. */
export function mix(a: Rgb | string, b: Rgb | string, weight: number): Rgb {
  const x = asRgb(a)
  const y = asRgb(b)
  return {
    r: x.r * weight + y.r * (1 - weight),
    g: x.g * weight + y.g * (1 - weight),
    b: x.b * weight + y.b * (1 - weight),
  }
}

/** Hue in degrees (0–360), saturation and lightness 0–1. */
export interface Hsl {
  h: number
  s: number
  l: number
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l }
  const s = d / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === R) h = ((G - B) / d) % 6
  else if (max === G) h = (B - R) / d + 2
  else h = (R - G) / d + 4
  h *= 60
  if (h < 0) h += 360
  return { h, s, l }
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const hp = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  const [r1, g1, b1] =
    hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x]
  const m = l - c / 2
  return { r: (r1 + m) * 255, g: (g1 + m) * 255, b: (b1 + m) * 255 }
}

/** Whether `accent`, as text and as a background, keeps AA contrast in `theme`. */
export function meetsContrast(accent: Rgb | string, theme: Theme): boolean {
  const { backgrounds, onAccent } = THEME_COLORS[theme]
  if (contrastRatio(accent, onAccent) < AA_CONTRAST) return false
  // Includes the hovered and selected rows, where the playing song's title is drawn in the accent.
  return backgrounds.every((bg) => contrastRatio(accent, bg) >= AA_CONTRAST)
}

/**
 * The color closest in lightness to `color` (same hue and saturation) that meets AA contrast in `theme`: darker
 * for the light theme, lighter for the dark one. A color that already meets it is returned as it is.
 */
export function fitToTheme(color: Rgb | string, theme: Theme): AccentPair {
  const rgb = asRgb(color)
  const onAccent = THEME_COLORS[theme].onAccent
  const exact = toHex(rgb)
  if (meetsContrast(exact, theme)) return { accent: exact, onAccent }

  const hsl = rgbToHsl(rgb)
  // Lightness that always works (black on the light theme, white on the dark one), and one that doesn't.
  let good = theme === 'light' ? 0 : 1
  let bad = hsl.l
  for (let i = 0; i < 24; i++) {
    const mid = (good + bad) / 2
    if (meetsContrast(toHex(hslToRgb({ ...hsl, l: mid })), theme)) good = mid
    else bad = mid
  }
  return { accent: toHex(hslToRgb({ ...hsl, l: good })), onAccent }
}

/**
 * The text colors drawn on a page header (REQ-UI-019): main and muted, per theme. Keep in sync with `--text` and
 * `--muted` in `src/ui/styles.css`.
 */
export const HEADER_TEXT: Record<Theme, readonly string[]> = {
  light: ['#171717', '#6b6b6b'],
  dark: ['#ededed', '#a3a3a3'],
}

/**
 * The color a page header is tinted with, from its cover's main color (REQ-UI-019): same hue and saturation, as
 * light (light theme) or dark (dark theme) as needed for its text, main and muted, to keep AA contrast (4.5:1).
 *
 * @requirement REQ-UI-019
 * @see docs/srs/07-ui.md
 */
export function headerTint(color: Rgb | string, theme: Theme): string {
  // Checked on the rounded hex, the color that is drawn.
  const passes = (hex: string) => HEADER_TEXT[theme].every((text) => contrastRatio(text, hex) >= AA_CONTRAST)
  const rgb = asRgb(color)
  if (passes(toHex(rgb))) return toHex(rgb)
  const hsl = rgbToHsl(rgb)
  let good = theme === 'light' ? 1 : 0
  let bad = hsl.l
  for (let i = 0; i < 24; i++) {
    const mid = (good + bad) / 2
    if (passes(toHex(hslToRgb({ ...hsl, l: mid })))) good = mid
    else bad = mid
  }
  return toHex(hslToRgb({ ...hsl, l: good }))
}

/** The accent for both themes, from a cover's main color. */
export function accentVariants(color: Rgb | string): AccentVariants {
  return { light: fitToTheme(color, 'light'), dark: fitToTheme(color, 'dark') }
}

/** Pixels below these are too grey or too dark to give an accent. */
const MIN_SATURATION = 0.25
const MIN_VALUE = 0.2
/** At least this share of the opaque pixels must be colorful, or the cover counts as grey. */
const MIN_COLORFUL_SHARE = 0.05
const HUE_BINS = 36

/**
 * A cover's main color from its RGBA pixels (e.g. `ImageData.data` of the cover drawn small): the colorful pixels
 * are grouped by hue, and the most saturated, most common hue wins; its pixels are averaged, weighted by their
 * saturation. `null` for a grey, black-and-white or transparent cover, which has no color to give.
 */
export function pickCoverColor(pixels: ArrayLike<number>): Rgb | null {
  const weight = new Float64Array(HUE_BINS)
  const sums = Array.from({ length: HUE_BINS }, () => ({ r: 0, g: 0, b: 0 }))
  let opaque = 0
  let colorful = 0
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3]! < 128) continue
    opaque++
    const r = pixels[i]!
    const g = pixels[i + 1]!
    const b = pixels[i + 2]!
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const value = max / 255
    const saturation = max === 0 ? 0 : (max - min) / max
    if (saturation < MIN_SATURATION || value < MIN_VALUE) continue
    colorful++
    const bin = Math.min(HUE_BINS - 1, Math.floor((rgbToHsl({ r, g, b }).h / 360) * HUE_BINS))
    const w = saturation * saturation * value
    weight[bin]! += w
    const sum = sums[bin]!
    sum.r += r * w
    sum.g += g * w
    sum.b += b * w
  }
  if (opaque === 0 || colorful < opaque * MIN_COLORFUL_SHARE) return null

  // Score each hue with its neighbors, so a hue split across two bins isn't beaten by a smaller, single-bin one.
  const around = (i: number) => [(i + HUE_BINS - 1) % HUE_BINS, i, (i + 1) % HUE_BINS]
  let best = 0
  let bestScore = -1
  for (let i = 0; i < HUE_BINS; i++) {
    const score = around(i).reduce((s, j) => s + weight[j]!, 0)
    if (score > bestScore) {
      best = i
      bestScore = score
    }
  }
  const total = { r: 0, g: 0, b: 0 }
  for (const j of around(best)) {
    total.r += sums[j]!.r
    total.g += sums[j]!.g
    total.b += sums[j]!.b
  }
  return { r: total.r / bestScore, g: total.g / bestScore, b: total.b / bestScore }
}
