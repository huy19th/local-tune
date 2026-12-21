import { expect, test } from '@playwright/test'

// Runs against the production build served under /local-tune/, as on GitHub Pages (project "chromium-pages").

test.describe('REQ-NFR-004: published on GitHub Pages', () => {
  test('works under the /local-tune/ sub-path: assets, manifest and service worker, also offline', async ({ page, context, request }) => {
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/local-tune/favicon.svg')
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/local-tune/manifest.webmanifest')

    const manifest = await (await request.get('manifest.webmanifest')).json()
    expect(manifest).toMatchObject({ id: '/local-tune/', start_url: '/local-tune/', scope: '/local-tune/' })
    for (const icon of manifest.icons as { src: string }[]) {
      expect(icon.src.startsWith('/local-tune/')).toBe(true)
      expect((await request.get(icon.src.replace('/local-tune/', ''))).ok()).toBe(true)
    }

    // The service worker takes over the page, under the sub-path.
    await page.evaluate(() => navigator.serviceWorker.ready)
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toMatch(/\/local-tune\/sw\.js$/)

    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await context.setOffline(false)
  })
})
