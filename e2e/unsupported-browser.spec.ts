import { expect, test } from '@playwright/test'

test.describe('REQ-NFR-001: browser compatibility', () => {
  test('shows the app where supported, and the right message elsewhere', async ({ page }, testInfo) => {
    await page.goto('/')
    const project = testInfo.project.name

    if (project === 'chromium' || project === 'brave-fs-enabled') {
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
      await expect(page.getByRole('alert')).toHaveCount(0)
    } else if (project === 'brave') {
      await expect(page.getByRole('alert')).toContainText('Brave needs one setting turned on')
      await expect(page.getByText('brave://flags/#file-system-access-api')).toBeVisible()
    } else {
      await expect(page.getByRole('alert')).toContainText("This browser isn't supported")
      await expect(page.getByText('Google Chrome')).toBeVisible()
      await expect(page.getByText('Microsoft Edge')).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
    }
  })
})
