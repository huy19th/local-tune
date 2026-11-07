import { expect, test } from '@playwright/test'

// The production build's service worker is tested in e2e/pwa.spec.ts.
test.describe('REQ-UI-011: install as an app and work offline', () => {
  test('the development server registers no service worker', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
    await page.waitForLoadState('load') // the build registers its service worker once the page has loaded
    await page.waitForTimeout(500)
    expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length))).toBe(0)
  })
})
