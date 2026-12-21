/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Light / dark page background of src/ui/styles.css (`--bg`), for the manifest and the theme-color meta tags
// in index.html. Keep the three in sync.
const LIGHT_BG = '#ffffff'

/**
 * Where the app is served: `/` for the dev server, the e2e builds and local previews; `/local-tune/` on GitHub Pages
 * (set by .github/workflows/deploy.yml). Every URL below is built from it.
 *
 * @requirement REQ-NFR-004
 * @see docs/srs/nfr.md
 */
const BASE = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    /**
     * Web app manifest and service worker, generated at build time only (REQ-UI-011). The dev server
     * registers no service worker: `devOptions` stays off, and `virtual:pwa-register` is a no-op there.
     *
     * @requirement REQ-UI-011
     * @see docs/srs/07-ui.md
     */
    VitePWA({
      // Never update on its own: src/platform/serviceWorker.ts shows "Reload" and waits for the user.
      registerType: 'prompt',
      injectRegister: false, // registered from src/main.tsx
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Local Tune',
        short_name: 'Local Tune',
        description: 'Play the music on your PC, right in your web browser.',
        id: BASE,
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        // The manifest takes one color; the installed window follows the theme through the theme-color meta
        // tags in index.html, which take precedence over these while the app is running.
        theme_color: LIGHT_BG,
        background_color: LIGHT_BG,
        icons: [
          { src: `${BASE}icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${BASE}icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
          { src: `${BASE}icons/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Every built file, including taglib-wasm's .wasm (tag editing works offline too). The library is
        // never cached: songs and covers are read from the folder handles and OPFS and played from blob: URLs,
        // which don't go through the service worker, and there are no runtime caching rules.
        // The favicon (includeAssets), the icons and the manifest are added by the plugin.
        globPatterns: ['**/*.{html,js,css,wasm,woff2}'],
        // taglib-web.wasm is ~0.7 MB; leave room for it to grow past Workbox's 2 MiB default.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: `${BASE}index.html`,
        cleanupOutdatedCaches: true,
        // Control the page on the first visit, so files loaded later in that session (the tag editor's
        // chunks) also come from the cache. Updates still wait for "Reload" (no skipWaiting).
        clientsClaim: true,
      },
    }),
  ],
  // Pre-bundle the scan worker's dependencies. Otherwise the dev server discovers them when the worker first
  // loads and reloads the page, killing the scan. taglib-wasm loads when the tag editor first opens (REQ-TAG-001).
  optimizeDeps: { include: ['music-metadata', 'dexie', 'taglib-wasm'] },
  server: { port: 3000, strictPort: true },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
