import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeOption } from '../features/settings/options/ThemeOption'
import { readPreference, writePreference } from './preferences'
import { applyTheme, followThemePreference, THEME, THEME_COLORS } from './theme'

const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')

/** The theme-color meta tags of index.html, as the page starts with them. */
function addThemeColorMetas() {
  const metas = html.match(/<meta name="theme-color"[^>]*>/g) ?? []
  document.head.innerHTML = metas.join('')
}

const metaColors = () =>
  [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((m) => [
    m.getAttribute('media'),
    m.getAttribute('content'),
  ])

/** Runs the inline script of index.html that applies the theme before the first paint. */
function runInlineScript() {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  expect(script).toBeDefined()
  new Function(script!)()
}

beforeEach(addThemeColorMetas)

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  document.head.innerHTML = ''
})

describe('REQ-UI-005: theme choice', () => {
  it('is stored as local-tune:theme, System by default', () => {
    expect(THEME.key).toBe('local-tune:theme')
    expect(readPreference(THEME)).toBe('system')
    localStorage.setItem('local-tune:theme', 'pink')
    expect(readPreference(THEME)).toBe('system')
    writePreference(THEME, 'dark')
    expect(localStorage.getItem('local-tune:theme')).toBe('dark')
  })

  it('index.html starts with each scheme’s page background as its theme-color', () => {
    expect(metaColors()).toEqual([
      ['(prefers-color-scheme: light)', THEME_COLORS.light],
      ['(prefers-color-scheme: dark)', THEME_COLORS.dark],
    ])
  })

  it('applies Light and Dark on <html> and to both theme-color tags; System removes the attribute', () => {
    applyTheme('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(metaColors().map(([, c]) => c)).toEqual([THEME_COLORS.dark, THEME_COLORS.dark])

    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(metaColors().map(([, c]) => c)).toEqual([THEME_COLORS.light, THEME_COLORS.light])

    // System: each tag gets its own scheme's color back, so the browser follows the system setting live.
    applyTheme('system')
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    expect(metaColors().map(([, c]) => c)).toEqual([THEME_COLORS.light, THEME_COLORS.dark])
  })

  it('follows the saved choice as it changes', () => {
    writePreference(THEME, 'light')
    const stop = followThemePreference()
    expect(document.documentElement.dataset.theme).toBe('light')
    act(() => writePreference(THEME, 'dark'))
    expect(document.documentElement.dataset.theme).toBe('dark')
    // From another tab: a storage event.
    localStorage.setItem('local-tune:theme', 'system')
    window.dispatchEvent(new StorageEvent('storage', { key: 'local-tune:theme' }))
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    stop()
    writePreference(THEME, 'dark')
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })

  it('the inline script in index.html applies the saved theme the same way, before the app loads', () => {
    for (const theme of ['light', 'dark'] as const) {
      localStorage.setItem('local-tune:theme', theme)
      runInlineScript()
      expect(document.documentElement.dataset.theme).toBe(theme)
      expect(metaColors().map(([, c]) => c)).toEqual([THEME_COLORS[theme], THEME_COLORS[theme]])
      document.documentElement.removeAttribute('data-theme')
      addThemeColorMetas()
    }

    for (const stored of [null, 'system', 'pink']) {
      if (stored === null) localStorage.removeItem('local-tune:theme')
      else localStorage.setItem('local-tune:theme', stored)
      runInlineScript()
      expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
      expect(metaColors().map(([, c]) => c)).toEqual([THEME_COLORS.light, THEME_COLORS.dark])
    }

    // Unreadable storage: System, and no error.
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(runInlineScript).not.toThrow()
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })

  it('Settings shows the Theme option with System chosen by default, and saves a new choice', () => {
    render(createElement(ThemeOption))
    const group = screen.getByRole('radiogroup', { name: 'Theme' })
    expect(group).toBeInTheDocument()
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')!.textContent)).toEqual([
      'System',
      'Light',
      'Dark',
    ])
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    expect(localStorage.getItem('local-tune:theme')).toBe('dark')
  })
})
