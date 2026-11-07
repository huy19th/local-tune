import { existsSync } from 'node:fs'
import { defineConfig, devices, type Project } from '@playwright/test'

// Set E2E_PORT when several worktrees run e2e at once: with reuseExistingServer, one worktree's tests
// would otherwise run against another worktree's dev server.
const PORT = Number(process.env.E2E_PORT ?? 4173)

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
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Firefox and Safari only need to show the unsupported-browser screen (REQ-NFR-001).
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testMatch: /unsupported-browser\.spec\.ts/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testMatch: /unsupported-browser\.spec\.ts/ },
    ...braveProjects,
  ],
})
