import { choicePreference, readPreference, subscribePreferences } from './preferences'

/**
 * The theme choice: System (follow the operating system, the default), Light or Dark.
 *
 * Applied as `data-theme="light" | "dark"` on `<html>` (no attribute for System), which switches the color tokens
 * in `src/ui/styles.css`; the `theme-color` meta tags (the installed app's title bar, REQ-UI-011) follow it.
 * The inline script in `index.html` does the same before the first paint; this module keeps it applied when the
 * choice changes, in this tab or another one.
 *
 * @requirement REQ-UI-005
 * @see docs/srs/07-ui.md
 */

export type Theme = 'system' | 'light' | 'dark'

export const THEME = choicePreference<Theme>('theme', ['system', 'light', 'dark'], 'system')

/** Page background (`--bg`) of each theme in src/ui/styles.css. Keep in sync with it and with index.html. */
export const THEME_COLORS = { light: '#ffffff', dark: '#121216' } as const

/** Sets the theme on `<html>` and the `theme-color` meta tags to match. */
export function applyTheme(theme: Theme, doc: Document = document) {
  const root = doc.documentElement
  if (theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', theme)

  // One tag per system scheme (its media attribute). With System, each keeps its own scheme's color, so the
  // browser picks the right one as the system setting changes; with Light or Dark, both show the chosen one.
  doc.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    const scheme = (meta.getAttribute('media') ?? '').includes('dark') ? 'dark' : 'light'
    meta.content = THEME_COLORS[theme === 'system' ? scheme : theme]
  })
}

/** Applies the saved theme now and whenever it changes. Returns a function that stops following it. */
export function followThemePreference(): () => void {
  let current: Theme | undefined
  const update = () => {
    const theme = readPreference(THEME)
    if (theme === current) return
    current = theme
    applyTheme(theme)
  }
  update()
  return subscribePreferences(update)
}
