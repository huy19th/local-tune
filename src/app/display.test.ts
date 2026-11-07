import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { DensityOption } from '../features/settings/options/DensityOption'
import { TextSizeOption } from '../features/settings/options/TextSizeOption'
import {
  applyDisplayPreferences,
  cardGridMetrics,
  DENSITY,
  rootFontSize,
  songRowMetrics,
  startDisplayPreferences,
  TEXT_SIZE,
  useDisplayMetrics,
} from './display'
import { readPreference, writePreference } from './preferences'

const root = document.documentElement

afterEach(() => {
  localStorage.clear()
  delete root.dataset.textSize
  delete root.dataset.density
  root.style.fontSize = ''
})

/** Runs the inline script of index.html, as the browser does before the first paint. */
function runInlineScript() {
  const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!)
  const script = scripts.find((s) => s.includes('local-tune:text-size'))
  expect(script).toBeDefined()
  new Function(script!)()
}

describe('REQ-UI-006: text size and density preferences', () => {
  it('default to Normal and Comfortable, and keep only known values', () => {
    expect(TEXT_SIZE.key).toBe('local-tune:text-size')
    expect(DENSITY.key).toBe('local-tune:density')
    expect(readPreference(TEXT_SIZE)).toBe('normal')
    expect(readPreference(DENSITY)).toBe('comfortable')
    localStorage.setItem(TEXT_SIZE.key, 'huge')
    localStorage.setItem(DENSITY.key, 'tight')
    expect(readPreference(TEXT_SIZE)).toBe('normal')
    expect(readPreference(DENSITY)).toBe('comfortable')
    writePreference(TEXT_SIZE, 'larger')
    writePreference(DENSITY, 'compact')
    expect(localStorage.getItem(TEXT_SIZE.key)).toBe('larger')
    expect(localStorage.getItem(DENSITY.key)).toBe('compact')
  })

  it('are applied on <html>, and again whenever they change', () => {
    const stop = startDisplayPreferences()
    expect(root.dataset.textSize).toBe('normal')
    expect(root.dataset.density).toBe('comfortable')
    writePreference(TEXT_SIZE, 'large')
    writePreference(DENSITY, 'compact')
    expect(root.dataset.textSize).toBe('large')
    expect(root.dataset.density).toBe('compact')
    stop()
  })

  it.each([
    [null, null],
    ['large', 'compact'],
    ['larger', 'comfortable'],
    ['huge', 'tight'],
  ])('index.html sets the same attributes before the first paint (text size %s, density %s)', (size, density) => {
    if (size) localStorage.setItem(TEXT_SIZE.key, size)
    if (density) localStorage.setItem(DENSITY.key, density)
    runInlineScript()
    const fromScript = { ...root.dataset }
    delete root.dataset.textSize
    delete root.dataset.density
    applyDisplayPreferences()
    expect(fromScript).toEqual({ ...root.dataset })
  })

  it('the settings options show and change the values', () => {
    render(createElement('div', null, createElement(TextSizeOption), createElement(DensityOption)))
    const textSize = screen.getByRole('radiogroup', { name: 'Text size' })
    expect(screen.getByRole('radio', { name: 'Normal' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Comfortable' })).toBeChecked()
    expect(textSize).toHaveTextContent('Large')
    fireEvent.click(screen.getByRole('radio', { name: 'Larger' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Compact' }))
    expect(readPreference(TEXT_SIZE)).toBe('larger')
    expect(readPreference(DENSITY)).toBe('compact')
    expect(screen.getByRole('radio', { name: 'Larger' })).toBeChecked()
  })
})

describe('REQ-UI-006: row heights of the virtualized lists', () => {
  it('song rows: 68px with 45px covers at today’s size, scaled by the root font size, tighter when compact', () => {
    expect(songRowMetrics('comfortable', 16)).toEqual({ rowHeight: 68, coverSize: 45 })
    expect(songRowMetrics('comfortable', 18)).toEqual({ rowHeight: 77, coverSize: 51 })
    expect(songRowMetrics('comfortable', 20)).toEqual({ rowHeight: 85, coverSize: 56 })
    expect(songRowMetrics('compact', 16)).toEqual({ rowHeight: 48, coverSize: 36 })
    expect(songRowMetrics('compact', 20)).toEqual({ rowHeight: 60, coverSize: 45 })
  })

  it('card grids: today’s sizes when comfortable, smaller cards and gaps when compact, text that scales', () => {
    expect(cardGridMetrics('comfortable', 16)).toEqual({ minCardWidth: 160, gap: 20, textHeight: 52 })
    expect(cardGridMetrics('comfortable', 20)).toEqual({ minCardWidth: 160, gap: 20, textHeight: 65 })
    const compact = cardGridMetrics('compact', 16)
    expect(compact.minCardWidth).toBeLessThan(160)
    expect(compact.gap).toBeLessThan(20)
  })

  it('px per rem come from the computed root font size, or the text size where none is computed', () => {
    root.style.fontSize = '22px'
    expect(rootFontSize('normal')).toBe(22)
    root.style.fontSize = ''
    // jsdom computes no font size: the text size's share of 16px.
    if (!parseFloat(getComputedStyle(root).fontSize)) {
      expect(rootFontSize('normal')).toBe(16)
      expect(rootFontSize('large')).toBe(18)
      expect(rootFontSize('larger')).toBe(20)
    }
  })

  it('useDisplayMetrics re-measures when an option changes', () => {
    const stop = startDisplayPreferences()
    root.style.fontSize = '16px'
    const { result } = renderHook(() => useDisplayMetrics())
    expect(result.current).toEqual({ density: 'comfortable', remPx: 16 })
    act(() => {
      root.style.fontSize = '20px' // as display.css does for "Larger"
      writePreference(TEXT_SIZE, 'larger')
    })
    expect(result.current.remPx).toBe(20)
    act(() => writePreference(DENSITY, 'compact'))
    expect(result.current).toEqual({ density: 'compact', remPx: 20 })
    stop()
  })
})
