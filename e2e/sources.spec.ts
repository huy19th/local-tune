import { expect, test, type Page } from '@playwright/test'
import { installFsStubs, pickFolder, setPermission, setRequestResult } from './helpers/fs-stubs'

const sourceList = (page: Page) => page.getByRole('list', { name: 'Music sources' })
const sourceItems = (page: Page) => sourceList(page).getByRole('listitem')

async function openSources(page: Page) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Sources' }).click()
}

// "Choose music folder" on the welcome screen (no sources yet), "Add folder" otherwise.
const addFolderButton = (page: Page) => page.getByRole('button', { name: /^(Add folder|Choose music folder)$/ })

async function addFolder(page: Page, name: string) {
  await pickFolder(page, name)
  await addFolderButton(page).click()
}

test.beforeEach(async ({ page }) => {
  await installFsStubs(page)
  await page.goto('/')
  await openSources(page)
})

test.describe('REQ-SRC-001: add a folder as music source', () => {
  test('adds picked folders with their names', async ({ page }) => {
    await addFolder(page, 'Jazz')
    await addFolder(page, 'Rock')
    await expect(sourceItems(page)).toHaveCount(2)
    await expect(sourceItems(page).nth(0)).toContainText('Jazz')
    await expect(sourceItems(page).nth(0)).toContainText('Available')
    await expect(sourceItems(page).nth(1)).toContainText('Rock')
  })

  test('does not add the same folder twice', async ({ page }) => {
    await addFolder(page, 'Jazz')
    await expect(sourceItems(page)).toHaveCount(1)
    await addFolder(page, 'Jazz')
    await expect(page.getByRole('status')).toHaveText(/“Jazz” is already in your music sources\./)
    await expect(sourceItems(page)).toHaveCount(1)
  })

  test('cancelling the picker changes nothing', async ({ page }) => {
    await addFolderButton(page).click() // no folder set = cancel
    await expect(page.getByRole('heading', { name: 'Local Tune', level: 1 })).toBeVisible()
    await expect(page.getByRole('status')).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
  })
})

test.describe('REQ-SRC-002: remember the list of added folders', () => {
  test('folders are still there, in order, after a reload', async ({ page }) => {
    for (const name of ['Jazz', 'Rock', 'Ambient']) await addFolder(page, name)
    await expect(sourceItems(page)).toHaveCount(3)

    await page.reload()
    await openSources(page)
    await expect(sourceItems(page)).toHaveText([/Jazz/, /Rock/, /Ambient/])
    await expect(sourceItems(page).filter({ hasText: 'Available' })).toHaveCount(3)
  })
})

test.describe('REQ-SRC-003: restore folder permission', () => {
  test('one "Restore access" click restores every folder that needs it', async ({ page }) => {
    for (const name of ['Jazz', 'Rock', 'Ambient']) await addFolder(page, name)
    await setPermission(page, 'Jazz', 'prompt')
    await setPermission(page, 'Ambient', 'prompt')

    await page.reload()
    const banner = page.getByRole('region', { name: 'Folder access' })
    // Shown on every page, not just Sources.
    await expect(banner).toContainText('needs your permission again to read 2 music folders')
    await openSources(page)
    await expect(sourceItems(page)).toHaveText([/Needs access/, /Available/, /Needs access/])

    await banner.getByRole('button', { name: 'Restore access' }).click()
    await expect(banner).toHaveCount(0)
    await expect(sourceItems(page).filter({ hasText: 'Available' })).toHaveCount(3)
  })

  test('a denied folder stays listed as denied and can be retried', async ({ page }) => {
    await addFolder(page, 'Jazz')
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

  test('re-picking a folder that needs access restores it', async ({ page }) => {
    await addFolder(page, 'Jazz')
    await setPermission(page, 'Jazz', 'prompt')
    await page.reload()
    await openSources(page)
    await expect(sourceItems(page)).toHaveText([/Needs access/])

    await setPermission(page, 'Jazz', 'granted') // the real picker grants read access
    await addFolder(page, 'Jazz')
    await expect(page.getByRole('status')).toHaveText(/Access to “Jazz” restored\./)
    await expect(sourceItems(page)).toHaveText([/Available/])
  })
})
