// Draws the app icon (REQ-UI-023) and writes it as public/favicon.svg and the PNG icons of the web app manifest
// (REQ-UI-011) in public/icons/. All of them are committed; run `npm run icons` again only when the drawing changes.
// Uses Playwright's Chromium (already a dev dependency) to rasterize the SVG, so nothing here reaches the app bundle.
//
// The drawing, made for Local Tune: a sound wave shaped like a Play button. Five round-ended bars, tallest on the
// left and shorter step by step to a dot on the right, so their outline is the Play triangle.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const ROOT = join(import.meta.dirname, '..')
const OUT = join(ROOT, 'public', 'icons')

// In a 64-unit box: bars 8 wide, 12 apart, centered on the middle line, of these lengths (round ends included).
// The ends of the bars lie on the two sides of a triangle; the last bar is as long as it is wide: a dot.
const BAR_WIDTH = 8
const BAR_PITCH = 12
const BAR_HEIGHTS = [56, 44, 32, 20, 8]

const MIDDLE = (BAR_HEIGHTS.length - 1) / 2
const bars = BAR_HEIGHTS.map((h, i) => {
  const x = (32 + (i - MIDDLE) * BAR_PITCH).toFixed(2)
  const half = (h / 2 - BAR_WIDTH / 2).toFixed(2)
  return `<line x1="${x}" y1="${(32 - half).toFixed(2)}" x2="${x}" y2="${(32 + +half).toFixed(2)}" />`
})

/**
 * The icon: the bars in `color`; `outline` draws a thin edge around them, `background` fills the square behind
 * them, `scale` shrinks them.
 */
function icon({ color, outline, background, scale = 1, style = '' }) {
  const transform = scale === 1 ? '' : ` transform="translate(32 32) scale(${scale}) translate(-32 -32)"`
  const group = (stroke, width) =>
    `<g class="bars" stroke="${stroke}" stroke-width="${width.toFixed(2)}" stroke-linecap="round">
      ${bars.join('\n      ')}
    </g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <!-- REQ-UI-023: the Local Tune icon, drawn by scripts/make-icons.mjs (npm run icons). -->${style}${
    background ? `\n  <rect width="64" height="64" fill="${background}" />` : ''
  }
  <g${transform}>${outline ? `\n    ${group(outline, BAR_WIDTH + 1.5).replace('class="bars" ', '')}` : ''}
    ${group(color, outline ? BAR_WIDTH - 0.5 : BAR_WIDTH)}
  </g>
</svg>
`
}

// The tab icon: near-black on a light browser and near-white on a dark one (Chromium applies the media query of an
// SVG favicon). The sidebar draws it as a mask in the text color instead. Drawn to the edges, as the original.
const favicon = icon({
  color: '#171717',
  style: `
  <style>@media (prefers-color-scheme: dark) { .bars { stroke: #ededed; } }</style>`,
})
writeFileSync(join(ROOT, 'public', 'favicon.svg'), favicon)
console.log('public/favicon.svg')

// Installed app icons sit on any taskbar or desktop: a light edge shows the bars on dark ones. A maskable icon is
// cropped to a shape the system picks: a white square with the bars inside the central safe zone (a circle of 40%
// of the size, 25.6 units; the round ends of the tallest bar are the farthest out, 37.9 units: at most 0.675).
const ICONS = [
  { file: 'icon-192.png', size: 192, svg: icon({ color: '#171717', outline: '#ffffff', scale: 0.96 }) },
  { file: 'icon-512.png', size: 512, svg: icon({ color: '#171717', outline: '#ffffff', scale: 0.96 }) },
  { file: 'icon-maskable-512.png', size: 512, svg: icon({ color: '#171717', background: '#fff', scale: 0.66 }) },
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
