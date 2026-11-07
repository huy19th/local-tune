// Renders the app icons of the web app manifest (REQ-UI-011) from public/favicon.svg into public/icons/.
// The PNGs are committed; run `npm run icons` again only when the favicon changes. Uses Playwright's
// Chromium (already a dev dependency) to rasterize the SVG, so nothing here reaches the app bundle.
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const ROOT = join(import.meta.dirname, '..')
const OUT = join(ROOT, 'public', 'icons')
const favicon = readFileSync(join(ROOT, 'public', 'favicon.svg'), 'utf8')

// A maskable icon is cropped to a shape chosen by the system (circle, squircle...): fill the whole square
// with the background and keep the drawing inside the central safe zone (a circle of 40% of the size).
const maskable = favicon
  .replace(/<rect [^>]*\/>/, '<rect width="64" height="64" fill="url(#bg)" />')
  .replace(/(<!--[^]*?-->\s*)([^]*)<\/svg>/, '$1<g transform="translate(32 32) scale(0.72) translate(-32 -32)">$2</g></svg>')
if (maskable === favicon) throw new Error('could not build the maskable icon: favicon.svg changed shape')

const ICONS = [
  { file: 'icon-192.png', size: 192, svg: favicon },
  { file: 'icon-512.png', size: 512, svg: favicon },
  { file: 'icon-maskable-512.png', size: 512, svg: maskable },
]

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
try {
  for (const { file, size, svg } of ICONS) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    const sized = svg.replace('<svg ', `<svg width="${size}" height="${size}" `)
    await page.setContent(`<html><body style="margin:0;background:transparent">${sized}</body></html>`)
    await page.locator('svg').screenshot({ path: join(OUT, file), omitBackground: true })
    await page.close()
    console.log(`public/icons/${file}`)
  }
} finally {
  await browser.close()
}
