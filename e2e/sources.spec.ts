import { expect, test, type Page } from '@playwright/test'
import { installFsStubs, pickFolder, setPermission, setRequestResult } from './helpers/fs-stubs'

const sourceList = (page: Page) => page.getByRole('list', { name: 'Music sources' })
const sourceItems = (page: Page) => sourceList(page).getByRole('listitem')

async function openSources(page: Page) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Sources' }).click()
}

// "Choose music folder" on the welcome screen (no folder yet), "Change folder" otherwise (REQ-SRC-007).
const folderButton = (page: Page) => page.getByRole('button', { name: /^(Change folder|Choose music folder)$/ })

async function chooseFolder(page: Page, name: string) {
  await pickFolder(page, name)
  await folderButton(page).click()
}

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
  await page.goto('/')
  await openSources(page)
})

test.describe('REQ-SRC-001: add a folder as music source', () => {
  test('adds the picked folder with its name', async ({ page }) => {
    await chooseFolder(page, 'Jazz')
    await expect(sourceItems(page)).toHaveCount(1)
    await expect(sourceItems(page).nth(0)).toContainText('Jazz')
    await expect(sourceItems(page).nth(0)).toContainText('Available')
  })

  test('does not add the same folder twice', async ({ page }) => {
    await chooseFolder(page, 'Jazz')
    await expect(sourceItems(page)).toHaveCount(1)
    await chooseFolder(page, 'Jazz')
    await expect(page.getByRole('status')).toHaveText(/“Jazz” is already your music folder\./)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(sourceItems(page)).toHaveCount(1)
  })

  test('cancelling the picker changes nothing', async ({ page }) => {
    await folderButton(page).click() // no folder set = cancel
    await expect(page.getByRole('heading', { name: 'Local Tune', level: 1 })).toBeVisible()
    await expect(page.getByRole('status')).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
  })
})

test.describe('REQ-SRC-002: remember the list of added folders', () => {
  test('the folder is still there after a reload', async ({ page }) => {
    await chooseFolder(page, 'Jazz')
    await expect(sourceItems(page)).toHaveCount(1)

    await page.reload()
    await openSources(page)
    await expect(sourceItems(page)).toHaveText([/Jazz.*Available/])
  })
})

test.describe('REQ-SRC-003: restore folder permission', () => {
  test('one "Restore access" click restores the folder', async ({ page }) => {
    await chooseFolder(page, 'Jazz')
    await expect(sourceItems(page)).toHaveText([/Jazz/]) // saved before the reload
    await setPermission(page, 'Jazz', 'prompt')

    await page.reload()
    const banner = page.getByRole('region', { name: 'Folder access' })
    // Shown on every page, not just Sources.
    await expect(banner).toContainText('needs your permission again to read 1 music folder')
    await openSources(page)
    await expect(sourceItems(page)).toHaveText([/Needs access/])

    await banner.getByRole('button', { name: 'Restore access' }).click()
    await expect(banner).toHaveCount(0)
    await expect(sourceItems(page)).toHaveText([/Available/])
  })

  test('a denied folder stays listed as denied and can be retried', async ({ page }) => {
    await chooseFolder(page, 'Jazz')
    await expect(sourceItems(page)).toHaveText([/Jazz/]) // saved before the reload
    await setPermission(page, 'Jazz', 'prompt')
    await setRequestResult(page, 'denied')
    await page.reload()
    await openSources(page)

    await page.getByRole('button', { name: 'Restore access' }).click()
    const jazz = sourceItems(page).filter({ hasText: 'Jazz' })
    await expect(jazz).toContainText('Access denied')
    await expect(page.getByRole('region', { name: 'Folder access' })).toHaveCount(0)

    await setRequestResult(page, 'granted')
    await jazz.getByRole('button', { name: 'Try again' }).click()
    await expect(jazz).toContainText('Available')
  })

  test('re-picking the folder with "Change folder" restores its access', async ({ page }) => {
    await chooseFolder(page, 'Jazz')
    await expect(sourceItems(page)).toHaveText([/Jazz/]) // saved before the reload
    await setPermission(page, 'Jazz', 'prompt')
    await page.reload()
    await openSources(page)
    await expect(sourceItems(page)).toHaveText([/Needs access/])

    await setPermission(page, 'Jazz', 'granted') // the real picker grants read access
    await chooseFolder(page, 'Jazz')
    await expect(page.getByRole('status')).toHaveText(/Access to “Jazz” restored\./)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(sourceItems(page)).toHaveText([/Available/])
  })
})

test.describe('REQ-SRC-007: only one music folder', () => {
  test('shows the one folder with "Change folder", "Rescan" and "Remove"; no "Add folder" or "Rescan all"', async ({ page }) => {
    await chooseFolder(page, 'Jazz')
    await expect(sourceItems(page)).toHaveText([/Jazz/])
    await expect(page.getByRole('button', { name: 'Change folder' })).toBeVisible()
    await expect(sourceItems(page).getByRole('button', { name: 'Rescan Jazz' })).toBeVisible()
    await expect(sourceItems(page).getByRole('button', { name: 'Remove Jazz' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add folder' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Rescan all' })).toHaveCount(0)
  })

  test('picking another folder asks first; cancelling keeps the folder', async ({ page }) => {
    await chooseFolder(page, 'Jazz')
    await expect(sourceItems(page)).toHaveText([/Jazz/])

    await folderButton(page).click() // cancelled picker
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await chooseFolder(page, 'Rock')
    const dialog = page.getByRole('dialog', { name: 'Change the music folder to “Rock”?' })
    await expect(dialog).toContainText('The files on your computer are not changed.')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(sourceItems(page)).toHaveText([/Jazz/])

    await chooseFolder(page, 'Rock')
    await dialog.getByRole('button', { name: 'Change folder' }).click()
    await expect(page.getByText('Music folder changed to “Rock”.')).toBeVisible()
    await expect(sourceItems(page)).toHaveText([/Rock.*Available/])

    await page.reload()
    await openSources(page)
    await expect(sourceItems(page)).toHaveText([/Rock/])
  })
})
