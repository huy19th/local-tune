import {
  AA_CONTRAST,
  accentVariants,
  contrastRatio,
  fitToTheme,
  HEADER_TEXT,
  headerTint,
  hslToRgb,
  meetsContrast,
  mix,
  parseHex,
  pickCoverColor,
  relativeLuminance,
  rgbToHsl,
  THEME_COLORS,
  toHex,
  type Rgb,
  type Theme,
} from './color'

/** RGBA pixels: `count` of each color. */
function pixels(...runs: [color: string, count: number, alpha?: number][]): Uint8ClampedArray {
  const out: number[] = []
  for (const [color, count, alpha = 255] of runs) {
    const { r, g, b } = parseHex(color)
    for (let i = 0; i < count; i++) out.push(r, g, b, alpha)
  }
  return new Uint8ClampedArray(out)
}

const hue = (c: Rgb) => rgbToHsl(c).h
const THEMES: Theme[] = ['light', 'dark']

describe('REQ-UI-007: color math', () => {
  it('parses and formats hex colors', () => {
    expect(parseHex('#3b5bdb')).toEqual({ r: 0x3b, g: 0x5b, b: 0xdb })
    expect(parseHex('fff')).toEqual({ r: 255, g: 255, b: 255 })
    expect(toHex({ r: 59.4, g: 91, b: 219 })).toBe('#3b5bdb')
    expect(toHex({ r: -3, g: 300, b: 0 })).toBe('#00ff00')
    expect(() => parseHex('blue')).toThrow()
  })

  it('computes WCAG luminance and contrast', () => {
    expect(relativeLuminance('#000')).toBe(0)
    expect(relativeLuminance('#fff')).toBeCloseTo(1)
    expect(contrastRatio('#000', '#fff')).toBeCloseTo(21)
    expect(contrastRatio('#fff', '#fff')).toBe(1)
    // Known value: #767676 on white is the lightest grey that passes AA.
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2)
    expect(contrastRatio('#3b5bdb', '#fff')).toBeCloseTo(contrastRatio('#fff', '#3b5bdb'))
  })

  it('mixes colors as color-mix(in srgb) does', () => {
    expect(toHex(mix('#ffffff', '#000000', 0.5))).toBe('#808080')
    expect(toHex(mix('#ff0000', '#0000ff', 1))).toBe('#ff0000')
    expect(toHex(mix('#ff0000', '#0000ff', 0))).toBe('#0000ff')
  })

  it('converts between RGB and HSL both ways', () => {
    for (const hex of ['#3b5bdb', '#e64980', '#20c997', '#fab005', '#808080', '#000000', '#ffffff', '#7950f2']) {
      expect(toHex(hslToRgb(rgbToHsl(parseHex(hex))))).toBe(hex)
    }
    expect(rgbToHsl(parseHex('#ff0000'))).toEqual({ h: 0, s: 1, l: 0.5 })
    expect(rgbToHsl(parseHex('#0000ff')).h).toBe(240)
  })

  it.each(THEMES)('keeps the app’s normal accent as it is where it already passes (%s)', (theme) => {
    expect(fitToTheme('#3b5bdb', 'light').accent).toBe('#3b5bdb')
    expect(meetsContrast('#3b5bdb', 'light')).toBe(true)
    expect(meetsContrast('#3b5bdb', 'dark')).toBe(false) // too dark for the dark page
    expect(fitToTheme('#3b5bdb', theme).onAccent).toBe(THEME_COLORS[theme].onAccent)
  })

  it('REQ-UI-014, REQ-UI-020: the row colors are the row overlays of styles.css drawn over the page, and the default accents pass on them', () => {
    expect(toHex(mix('#000000', '#ffffff', 0.05))).toBe(THEME_COLORS.light.backgrounds[2])
    expect(toHex(mix('#000000', '#ffffff', 0.1))).toBe(THEME_COLORS.light.backgrounds[3])
    expect(toHex(mix('#ffffff', '#121212', 0.1))).toBe(THEME_COLORS.dark.backgrounds[2])
    expect(toHex(mix('#ffffff', '#121212', 0.19))).toBe(THEME_COLORS.dark.backgrounds[3])
    expect(meetsContrast('#171717', 'light')).toBe(true)
    expect(meetsContrast('#ededed', 'dark')).toBe(true)
    expect(meetsContrast('#3b5bdb', 'light')).toBe(true) // the former light accent still passes (REQ-UI-007)
  })

  const samples = [
    '#3b5bdb', '#ffeb3b', '#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000', '#e64980', '#20c997', '#1a1a2e',
    '#f8f9fa', '#ff9f1c', '#7950f2', '#123456', '#c0ffee', '#808080',
  ]

  it.each(samples)('makes %s readable in both themes: on the page, on surfaces, on hovered and selected rows, and under text', (hex) => {
    const variants = accentVariants(hex)
    for (const theme of THEMES) {
      const { accent, onAccent } = variants[theme]
      expect(contrastRatio(accent, onAccent)).toBeGreaterThanOrEqual(AA_CONTRAST)
      for (const bg of THEME_COLORS[theme].backgrounds) {
        expect(contrastRatio(accent, bg)).toBeGreaterThanOrEqual(AA_CONTRAST)
      }
    }
  })

  it('keeps the hue, and moves lightness only as far as needed', () => {
    const yellow = parseHex('#ffeb3b')
    const light = parseHex(fitToTheme(yellow, 'light').accent)
    expect(relativeLuminance(light)).toBeLessThan(relativeLuminance(yellow))
    expect(Math.abs(hue(light) - hue(yellow))).toBeLessThan(3)
    // Only just enough: a little lighter would fail.
    const hsl = rgbToHsl(light)
    expect(meetsContrast(toHex(hslToRgb({ ...hsl, l: hsl.l + 0.02 })), 'light')).toBe(false)

    const navy = parseHex('#1a237e')
    const dark = parseHex(fitToTheme(navy, 'dark').accent)
    expect(relativeLuminance(dark)).toBeGreaterThan(relativeLuminance(navy))
    expect(Math.abs(hue(dark) - hue(navy))).toBeLessThan(3)
    const dhsl = rgbToHsl(dark)
    expect(meetsContrast(toHex(hslToRgb({ ...dhsl, l: dhsl.l - 0.02 })), 'dark')).toBe(false)
  })
})

describe('REQ-UI-007: picking a cover’s main color', () => {
  it('takes the color of a plain cover', () => {
    expect(toHex(pickCoverColor(pixels(['#3b5bdb', 64]))!)).toBe('#3b5bdb')
  })

  it('prefers the colorful part over grey, black and white areas', () => {
    const color = pickCoverColor(pixels(['#ffffff', 400], ['#000000', 300], ['#777777', 200], ['#e64980', 60]))!
    expect(toHex(color)).toBe('#e64980')
  })

  it('prefers a saturated color over a more common but duller one', () => {
    // A large muted blue-grey area and a smaller vivid orange.
    const color = pickCoverColor(pixels(['#8a96a8', 300], ['#ff7a00', 100]))!
    expect(hue(color)).toBeCloseTo(hue(parseHex('#ff7a00')), 0)
  })

  it('averages the shades of the winning hue', () => {
    const color = pickCoverColor(pixels(['#ff0000', 50], ['#cc0000', 50], ['#00ff00', 10]))!
    expect(color.g).toBe(0)
    expect(color.b).toBe(0)
    expect(color.r).toBeGreaterThan(0xcc)
    expect(color.r).toBeLessThan(0xff)
  })

  it('groups reds on both sides of hue 0', () => {
    // #ff0022 (hue ~352) and #ff2200 (hue ~8) are the same red to the eye, together they beat a larger green.
    const color = pickCoverColor(pixels(['#ff0022', 60], ['#ff2200', 60], ['#00cc44', 80]))!
    expect(color.r).toBeGreaterThan(200)
    expect(color.g).toBeLessThan(40)
  })

  it('gives nothing for grey, black-and-white, transparent or empty covers', () => {
    expect(pickCoverColor(pixels(['#ffffff', 50], ['#000000', 50], ['#888888', 50]))).toBeNull()
    expect(pickCoverColor(pixels(['#e64980', 50, 0]))).toBeNull()
    expect(pickCoverColor(new Uint8ClampedArray())).toBeNull()
    // A speck of color in a grey cover doesn't count.
    expect(pickCoverColor(pixels(['#808080', 1000], ['#ff0000', 10]))).toBeNull()
  })

  it('ignores transparent pixels', () => {
    expect(toHex(pickCoverColor(pixels(['#20c997', 20], ['#ff0000', 500, 10]))!)).toBe('#20c997')
  })
})

describe('REQ-UI-019: header tint', () => {
  const samples = ['#3b5bdb', '#ffeb3b', '#ff0000', '#20c997', '#ffffff', '#000000', '#e64980', '#1a1a2e', '#f8f9fa']
  it.each(samples)('tints with %s and keeps the header text readable in both themes', (hex) => {
    for (const theme of THEMES) {
      const tint = headerTint(hex, theme)
      for (const text of HEADER_TEXT[theme]) expect(contrastRatio(text, tint)).toBeGreaterThanOrEqual(AA_CONTRAST)
    }
  })

  it('keeps the hue: darker in the dark theme, lighter in the light theme', () => {
    const red = parseHex('#e03131')
    const dark = parseHex(headerTint(red, 'dark'))
    const light = parseHex(headerTint(red, 'light'))
    expect(relativeLuminance(dark)).toBeLessThan(relativeLuminance(red))
    expect(relativeLuminance(light)).toBeGreaterThan(relativeLuminance(red))
    expect(Math.abs(hue(dark) - hue(red))).toBeLessThan(3)
    expect(Math.abs(hue(light) - hue(red))).toBeLessThan(3)
    // A color that already passes is kept.
    expect(headerTint('#2b1d4a', 'dark')).toBe('#2b1d4a')
  })

  it('HEADER_TEXT matches the theme colors of styles.css', () => {
    expect(HEADER_TEXT.dark).toEqual(['#ededed', '#a3a3a3'])
    expect(HEADER_TEXT.light).toEqual(['#171717', '#6b6b6b'])
  })
})
