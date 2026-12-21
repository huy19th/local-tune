import { expect, test, type Page } from '@playwright/test'
import { addFixtureLibrary, nav, nowPlaying, slowDown, songList } from './helpers/setup'

/** REQ-LIB-008: selecting songs by clicking rows with Ctrl and Shift, as in a file manager. */

const row = (page: Page, title: string) => songList(page).getByRole('listitem').filter({ hasText: title }).first()
const checkbox = (page: Page, title: string) => songList(page).getByRole('checkbox', { name: `Select ${title}` })
const bar = (page: Page) => page.getByRole('toolbar', { name: 'Selected songs' })
/** Clicks a row on its duration, away from its links and buttons. */
const clickRow = (page: Page, title: string, modifiers: ('ControlOrMeta' | 'Shift')[] = []) =>
  row(page, title).locator('.col-duration').click({ modifiers })

test.beforeEach(async ({ page }) => {
  await addFixtureLibrary(page)
  await nav(page).getByRole('button', { name: 'Songs' }).click()
  await expect(row(page, 'Sunrise')).toBeVisible()
})

test.describe('REQ-LIB-008: select songs with Ctrl and Shift', () => {
  test('a plain click does nothing while selection is off', async ({ page }) => {
    await clickRow(page, 'Sunrise')
    await expect(checkbox(page, 'Sunrise')).toHaveCount(0)
    await expect(bar(page)).toHaveCount(0)
  })

  test('Ctrl+click turns selection on and toggles the row; a plain click then toggles rows', async ({ page }) => {
    await clickRow(page, 'Sunrise', ['ControlOrMeta'])
    await expect(checkbox(page, 'Sunrise')).toBeChecked()
    await expect(page.getByRole('button', { name: 'Done' })).toBeVisible()
    await expect(bar(page)).toContainText('1 selected')

    await clickRow(page, 'Dusk')
    await expect(checkbox(page, 'Dusk')).toBeChecked()
    await expect(bar(page)).toContainText('2 selected')
    await clickRow(page, 'Sunrise', ['ControlOrMeta'])
    await expect(checkbox(page, 'Sunrise')).not.toBeChecked()
    await expect(bar(page)).toContainText('1 selected')
  })

  test('Shift+click selects a range in the shown order, without selecting text', async ({ page }) => {
    const rows = songList(page).getByRole('listitem')
    await rows.nth(1).locator('.col-duration').click({ modifiers: ['ControlOrMeta'] })
    await rows.nth(4).locator('.col-duration').click({ modifiers: ['Shift'] })
    await expect(bar(page)).toContainText('4 selected')
    for (const i of [1, 2, 3, 4]) await expect(rows.nth(i).getByRole('checkbox')).toBeChecked()
    for (const i of [0, 5]) await expect(rows.nth(i).getByRole('checkbox')).not.toBeChecked()
    expect(await page.evaluate(() => String(window.getSelection()))).toBe('')
  })

  test('links and buttons keep their action, and a double-click still plays', async ({ page }) => {
    await slowDown(page)
    await clickRow(page, 'Sunrise', ['ControlOrMeta'])
    await row(page, 'Dusk').getByRole('button', { name: 'More options' }).click()
    await expect(page.getByRole('menu')).toBeVisible()
    await expect(checkbox(page, 'Dusk')).not.toBeChecked()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    // Escape closed only the menu.
    await expect(checkbox(page, 'Sunrise')).toBeChecked()

    await row(page, 'Dusk').locator('.col-duration').dblclick()
    await expect(nowPlaying(page)).toHaveText('Dusk')
  })

  test('Escape ends selection', async ({ page }) => {
    await clickRow(page, 'Sunrise', ['ControlOrMeta'])
    await expect(bar(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(checkbox(page, 'Sunrise')).toHaveCount(0)
    await expect(bar(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Select', exact: true })).toBeVisible()
  })
})

test.describe('REQ-LIB-010: selection toolbar', () => {
  test('shows every action as soon as selection is on, disabled until a song is selected', async ({ page }) => {
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await expect(bar(page)).toContainText('0 selected')
    const actions = bar(page).getByRole('button')
    await expect(actions).toHaveText(['Add to playlist', 'Edit tags', 'Clear selection'])
    for (const action of await actions.all()) {
      await expect(action).toBeDisabled()
      // Icon before the label, one height for every button of the row.
      await expect(action.locator('svg')).toHaveCount(1)
      expect((await action.boundingBox())!.height).toBe((await page.getByRole('button', { name: 'Done' }).boundingBox())!.height)
    }

    await checkbox(page, 'Sunrise').click()
    await expect(bar(page)).toContainText('1 selected')
    for (const action of await actions.all()) await expect(action).toBeEnabled()
    await bar(page).getByRole('button', { name: 'Clear selection' }).click()
    await expect(bar(page)).toContainText('0 selected')
    await expect(bar(page).getByRole('button', { name: 'Edit tags' })).toBeDisabled()
  })

  test('narrow windows show only the icons, keeping the names', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 700 })
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    const editTags = bar(page).getByRole('button', { name: 'Edit tags' })
    await expect(editTags).toHaveAttribute('title', 'Edit tags')
    expect((await editTags.boundingBox())!.width).toBeLessThanOrEqual(40)
  })
})
