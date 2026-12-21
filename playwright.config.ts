import { existsSync } from 'node:fs'
import { defineConfig, devices, type Project } from '@playwright/test'

// Set E2E_PORT when several worktrees run e2e at once: with reuseExistingServer, one worktree's tests
// would otherwise run against another worktree's dev server.
const PORT = Number(process.env.E2E_PORT ?? 4173)
// The production build, with its service worker, for e2e/pwa.spec.ts (REQ-UI-011): the dev server has none.
const BUILD_PORT = PORT + 1000
// The same build under GitHub Pages' sub-path (REQ-NFR-004).
const PAGES_PORT = PORT + 1001
const PAGES_BASE = '/local-tune/'

// Brave runs locally when installed (not in CI): default Brave must show the "enable the flag" screen,
// and Brave with the File System Access API enabled must run the app.
const BRAVE_PATH = process.env.BRAVE_PATH ?? 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe'
const braveProjects: Project[] = existsSync(BRAVE_PATH)
  ? [
      {
        name: 'brave',
        use: { ...devices['Desktop Chrome'], launchOptions: { executablePath: BRAVE_PATH } },
        testMatch: /unsupported-browser\.spec\.ts/,
      },
      {
        name: 'brave-fs-enabled',
        use: {
          ...devices['Desktop Chrome'],
          launchOptions: { executablePath: BRAVE_PATH, args: ['--enable-features=FileSystemAccessAPI'] },
        },
        testMatch: /unsupported-browser\.spec\.ts/,
      },
    ]
  : []

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PORT}` },
  webServer: [
    {
      command: `npx vite --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
    },
    {
      // Always a fresh build; fails if the port is taken, like --strictPort.
      command: `npx vite build --logLevel warn && node scripts/e2e-preview-server.mjs dist ${BUILD_PORT}`,
      url: `http://localhost:${BUILD_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `npx vite build --logLevel warn --outDir dist-pages && node scripts/e2e-preview-server.mjs dist-pages ${PAGES_PORT} ${PAGES_BASE}`,
      url: `http://localhost:${PAGES_PORT}${PAGES_BASE}`,
      env: { BASE_PATH: PAGES_BASE },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /(pwa|pages)\.spec\.ts/ },
    // The player's tests again with the visualizer on (REQ-UI-009): its audio graph changes the audio path.
    {
      name: 'chromium-visualizer',
      use: {
        ...devices['Desktop Chrome'],
        storageState: {
          cookies: [],
          origins: [{ origin: `http://localhost:${PORT}`, localStorage: [{ name: 'local-tune:visualizer', value: 'bars' }] }],
        },
      },
      testMatch: /(player|media-session)\.spec\.ts/,
    },
    // And with the equalizer, an effect and the Mood strip on (REQ-AUD-001, REQ-AUD-002, REQ-UI-013): the sound
    // goes through the whole chain, and the strip lies over the player bar the tests click.
    {
      name: 'chromium-sound',
      use: {
        ...devices['Desktop Chrome'],
        storageState: {
          cookies: [],
          origins: [
            {
              origin: `http://localhost:${PORT}`,
              localStorage: [
                { name: 'local-tune:equalizer', value: 'true' },
                { name: 'local-tune:equalizer-settings', value: '-5,5,4,3,1,-1,-1,1,3,4,5' },
                { name: 'local-tune:effect', value: 'reverb' },
                { name: 'local-tune:visualizer', value: 'mood' },
              ],
            },
          ],
        },
      },
      testMatch: /(player|media-session)\.spec\.ts/,
    },
    // Service worker, install and offline tests run against the production build (REQ-UI-011).
    {
      name: 'chromium-build',
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${BUILD_PORT}` },
      testMatch: /pwa\.spec\.ts/,
    },
    {
      name: 'chromium-pages',
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PAGES_PORT}${PAGES_BASE}` },
      testMatch: /pages\.spec\.ts/,
    },
    // Firefox and Safari only need to show the unsupported-browser screen (REQ-NFR-001).
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testMatch: /unsupported-browser\.spec\.ts/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testMatch: /unsupported-browser\.spec\.ts/ },
    ...braveProjects,
  ],
})
