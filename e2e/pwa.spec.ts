import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, slowDown, songList } from './helpers/setup'

// Runs against the production build (project "chromium-build"): only it has the manifest and service worker.

const isPlaying = (page: Page) => page.evaluate(() => !document.querySelector('audio')!.paused)
const updateMessage = (page: Page) => page.getByText('A new version of Local Tune is available.')

/** Waits until the service worker has cached the app and controls the page. */
async function waitForServiceWorker(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated')
}

/** Every URL in the page's Cache Storage. */
const cachedUrls = (page: Page) =>
  page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) urls.push(request.url)
    }
    return urls
  })

/** Makes the server publish a "new version" of the service worker for this context (scripts/e2e-preview-server.mjs). */
async function publishNewVersion(context: BrowserContext, baseURL: string) {
  await context.addCookies([{ name: 'e2e-sw-version', value: '2', url: baseURL }])
}

/** Marks the page, to tell whether it has been reloaded since. */
const markPage = (page: Page) => page.evaluate(() => ((window as { e2eMark?: boolean }).e2eMark = true))
const isMarked = (page: Page) => page.evaluate(() => (window as { e2eMark?: boolean }).e2eMark === true)

test.describe('REQ-UI-011: install as an app and work offline', () => {
  test('serves a valid web app manifest, so the browser offers to install the app', async ({ page, request }) => {
    await page.goto('/')
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
    await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2)

    const manifest = await (await request.get('/manifest.webmanifest')).json()
    expect(manifest).toMatchObject({
      name: 'Local Tune',
      short_name: 'Local Tune',
      display: 'standalone',
      start_url: '/',
      theme_color: '#ffffff',
      background_color: '#ffffff',
    })
    // Each icon exists, is a PNG, and has the size it claims (width and height from the PNG header).
    for (const icon of manifest.icons as { src: string; sizes: string; purpose?: string }[]) {
      const response = await request.get(icon.src)
      expect(response.headers()['content-type']).toBe('image/png')
      const png = await response.body()
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.src).toBe(icon.sizes)
    }
    expect(manifest.icons.map((i: { sizes: string; purpose?: string }) => `${i.sizes} ${i.purpose ?? 'any'}`)).toEqual([
      '192x192 any',
      '512x512 any',
      '512x512 maskable',
    ])

    // Chromium's own install check: no errors means it offers "Install Local Tune".
    await waitForServiceWorker(page)
    const cdp = await page.context().newCDPSession(page)
    const { errors } = await cdp.send('Page.getAppManifest')
    expect(errors).toEqual([])
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
    expect(installabilityErrors).toEqual([])
  })

  test('after the first visit, opens, plays and edits tags with the network disconnected', async ({ page, context }) => {
    await addFixtureLibrary(page)
    await waitForServiceWorker(page)

    await context.setOffline(true)
    expect(await page.evaluate(() => navigator.onLine)).toBe(false)
    await page.reload()
    // The network really is gone: a file that isn't cached (sw.js) can't be fetched.
    expect(await page.evaluate(() => fetch('/sw.js').then(() => 'fetched', () => 'failed'))).toBe('failed')

    // The app and the library come back without the network.
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await expect(songList(page).getByRole('listitem')).toHaveCount(9)

    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect.poll(() => isPlaying(page)).toBe(true)

    // The tag editor's code and taglib's WebAssembly were never loaded online: they come from the cache.
    const sunrise = songList(page).getByRole('listitem').filter({ hasText: 'Sunrise' })
    await sunrise.getByRole('button', { name: 'More options for Sunrise' }).click()
    await page.getByRole('menuitem', { name: 'Edit tags' }).click()
    const editor = page.getByRole('dialog', { name: 'Edit tags' })
    await expect(editor.getByLabel('Title', { exact: true })).toHaveValue('Sunrise')
    await editor.getByLabel('Album', { exact: true }).fill('Offline Light')
    await editor.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Saved tags of “Sunrise”.')).toBeVisible()
    await expect(sunrise).toContainText('Offline Light')
  })

  test('caches only the app’s own files and sends nothing to other sites', async ({ page, context, baseURL }) => {
    const origin = new URL(baseURL!).origin
    const requested: string[] = []
    context.on('request', (r) => requested.push(r.url()))

    await addFixtureLibrary(page)
    await waitForServiceWorker(page)
    // Use the library: play a song (with its cover) and open the tag editor.
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect.poll(() => isPlaying(page)).toBe(true)
    await songList(page).getByRole('button', { name: 'More options for Sunrise' }).click()
    await page.getByRole('menuitem', { name: 'Edit tags' }).click()
    await expect(page.getByRole('dialog', { name: 'Edit tags' }).getByLabel('Title', { exact: true })).toHaveValue('Sunrise')

    const cached = await cachedUrls(page)
    expect(cached.length).toBeGreaterThan(0)
    for (const url of cached) {
      const { origin: cachedOrigin, pathname } = new URL(url)
      expect(cachedOrigin, url).toBe(origin)
      expect(pathname, url).toMatch(/^\/(index\.html|favicon\.svg|manifest\.webmanifest|icons\/[\w-]+\.png|assets\/[\w.-]+\.(js|css|wasm|woff2))$/)
    }
    expect(cached.some((url) => url.endsWith('.wasm'))).toBe(true)

    // Network requests only go to the app's own server; songs and covers are read locally (blob: URLs).
    for (const url of requested) expect(url.startsWith(`${origin}/`) || /^(blob|data):/.test(url), url).toBe(true)
  })

  test('offers "Reload" for a new version, and never reloads by itself during playback', async ({ page, context, baseURL }) => {
    await addFixtureLibrary(page)
    await waitForServiceWorker(page)
    await nav(page).getByRole('button', { name: 'Songs' }).click()
    await slowDown(page)
    await page.getByRole('button', { name: 'Play Sunrise' }).click()
    await expect.poll(() => isPlaying(page)).toBe(true)
    await markPage(page)

    // A new version is published while the music plays; the app finds it (as its periodic check does).
    await publishNewVersion(context, baseURL!)
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
    await expect(updateMessage(page)).toBeVisible()
    await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())!.waiting)).toBe(true)

    // A second window of the app (e.g. the installed app) offers it too; reloading there doesn't reload this one.
    const other = await context.newPage()
    await other.goto('/')
    await expect(updateMessage(other)).toBeVisible()
    await markPage(other)
    await other.getByRole('button', { name: 'Reload' }).click()
    await expect.poll(() => isMarked(other).catch(() => false)).toBe(false)
    await expect(updateMessage(other)).toHaveCount(0)
    await expect.poll(() => other.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())!.waiting)).toBe(false)

    // The first window was neither reloaded nor stopped, and still offers "Reload".
    await page.waitForTimeout(1000)
    expect(await isMarked(page)).toBe(true)
    expect(await isPlaying(page)).toBe(true)
    await expect(nowPlaying(page)).toHaveText('Sunrise')
    await expect(updateMessage(page)).toBeVisible()

    // "Later" hides the message; "Reload" (here, after the new version took over) reloads this window.
    await page.getByRole('button', { name: 'Later' }).click()
    await expect(updateMessage(page)).toHaveCount(0)
    await page.reload()
    await expect(updateMessage(page)).toHaveCount(0) // the new version is the current one now
  })

  test('"Reload" activates the waiting version and reloads the window', async ({ page, context, baseURL }) => {
    await page.goto('/')
    await waitForServiceWorker(page)
    await markPage(page)

    await publishNewVersion(context, baseURL!)
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
    await expect(updateMessage(page)).toBeVisible()
    await page.waitForTimeout(1000)
    expect(await isMarked(page)).toBe(true) // waits for the user

    await page.getByRole('button', { name: 'Reload' }).click()
    await expect.poll(() => isMarked(page).catch(() => false)).toBe(false)
    await expect(updateMessage(page)).toHaveCount(0)
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.waiting)).toBeNull()
  })
})
