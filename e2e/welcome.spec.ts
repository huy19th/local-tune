import { expect, test } from '@playwright/test'
import { installFsStubs, pickFolder } from './helpers/fs-stubs'

const nav = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Main' })

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
  await page.goto('/')
})

test.describe('REQ-SRC-006: welcome screen when there are no music sources', () => {
  test('opens on Sources with the welcome when there are no sources', async ({ page }) => {
    await expect(nav(page).getByRole('button', { name: 'Sources' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { name: 'Local Tune', level: 1 })).toBeVisible()
    await expect(page.getByRole('list', { name: 'About Local Tune' }).getByRole('listitem')).toHaveText([
      'No account',
      'Nothing uploaded',
      'Music stays on this computer',
    ])
    await expect(page.getByText('Supported formats: mp3, m4a, flac, wav')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Music sources' })).toHaveCount(0)
  })

  test('"Choose music folder" adds a folder and shows the source list, staying on Sources', async ({ page }) => {
    await pickFolder(page, 'Jazz')
    await page.getByRole('button', { name: 'Choose music folder' }).click()

    await expect(page.getByRole('heading', { name: 'Local Tune', level: 1 })).toHaveCount(0)
    await expect(page.getByRole('list', { name: 'Music sources' }).getByRole('listitem')).toHaveText([/Jazz/])
    await expect(nav(page).getByRole('button', { name: 'Sources' })).toHaveAttribute('aria-current', 'page')
  })

  test('opens on Songs once a source exists', async ({ page }) => {
    await pickFolder(page, 'Jazz')
    await page.getByRole('button', { name: 'Choose music folder' }).click()
    await expect(page.getByRole('list', { name: 'Music sources' })).toBeVisible()

    await page.reload()
    await expect(nav(page).getByRole('button', { name: 'Songs' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { name: 'Songs' })).toBeVisible()
  })
})
