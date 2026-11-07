import { describe, expect, it } from 'vitest'
import { readPreference, writePreference } from '../../app/preferences'
import { applySkin, effectiveSkin, SKIN, SKINS, type SkinConditions } from './skin'

const normal: SkinConditions = { hasCover: true, reducedTransparency: false, forcedColors: false }

describe('REQ-UI-008: app skin', () => {
  afterEach(() => localStorage.clear())

  it('is Plain by default and remembers the choice', () => {
    expect(readPreference(SKIN)).toBe('plain')
    writePreference(SKIN, 'glass')
    expect(localStorage.getItem('local-tune:skin')).toBe('glass')
    expect(readPreference(SKIN)).toBe('glass')
  })

  it('ignores an unknown stored skin', () => {
    localStorage.setItem('local-tune:skin', 'neon')
    expect(readPreference(SKIN)).toBe('plain')
  })

  it('shows every skin as chosen when nothing stops it', () => {
    for (const skin of SKINS) expect(effectiveSkin(skin, normal)).toBe(skin)
  })

  it('falls back from Cover to Tinted without cover art', () => {
    expect(effectiveSkin('cover', { ...normal, hasCover: false })).toBe('tinted')
    expect(effectiveSkin('glass', { ...normal, hasCover: false })).toBe('glass')
  })

  it.each([
    ['reduced transparency', { reducedTransparency: true }],
    ['forced colors', { forcedColors: true }],
  ])('falls back from Glass and Cover to Plain with %s', (_, condition) => {
    for (const hasCover of [true, false]) {
      expect(effectiveSkin('glass', { ...normal, hasCover, ...condition })).toBe('plain')
      expect(effectiveSkin('cover', { ...normal, hasCover, ...condition })).toBe('plain')
    }
    expect(effectiveSkin('tinted', { ...normal, ...condition })).toBe('tinted')
  })

  it('applies the skin as data-skin on <html>', () => {
    applySkin('tinted')
    expect(document.documentElement.dataset.skin).toBe('tinted')
    applySkin('plain')
    expect(document.documentElement.dataset.skin).toBe('plain')
  })
})
