import { expect, test, type Page } from '@playwright/test'
import { installFsStubs } from './helpers/fs-stubs'
import { addFixtureLibrary, nav, player, readTable, songList } from './helpers/setup'

const BULK = 600
const TOTAL = BULK + 9

const appearance = (page: Page) => page.getByRole('region', { name: 'Appearance' })
const textSize = (page: Page) => appearance(page).getByRole('radiogroup', { name: 'Text size' })
const density = (page: Page) => appearance(page).getByRole('radiogroup', { name: 'Density' })

async function openSettings(page: Page) {
  await nav(page).getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
}

async function openSongs(page: Page) {
  await nav(page).getByRole('button', { name: 'Songs', exact: true }).click()
  await expect(songList(page).getByRole('listitem').first()).toBeVisible()
}

const rootFontSize = (page: Page) => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))

/** Adds `BULK` songs to the fixture library's source ("Bulk 0000"...), then reloads to show them. */
async function addBulkSongs(page: Page) {
  const [template] = await readTable<Record<string, unknown>>(page, 'songs')
  await page.evaluate(
    ([template, count]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('local-tune')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('songs', 'readwrite')
          const store = tx.objectStore('songs')
          for (let i = 0; i < count; i++) {
            const n = String(i).padStart(4, '0')
            const relPath = `bulk/${n}.mp3`
            store.put({ ...template, id: `${template.sourceId}:${relPath}`, relPath, title: `Bulk ${n}`, coverId: undefined })
          }
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
    [template!, BULK] as const,
  )
  await page.reload()
}

/** The Songs list's scroll area and the rows in it, by their offset from the top of the list. */
// REQ-UI-022: the page scrolls as a whole; the top row of the list is the one just below the sticky top bar.
const scroller = (page: Page) => page.locator('main')

/** Scrolls the page so row `index` of the Songs list is the top row, and checks it is shown right there. */
async function scrollToRow(page: Page, index: number, rowHeight: number) {
  await scroller(page).evaluate(
    (el, into) => {
      const list = el.querySelector('.song-list')!.getBoundingClientRect()
      const bar = el.querySelector('.top-bar')!.getBoundingClientRect()
      el.scrollTop += list.top - bar.bottom + into
    },
    index * rowHeight,
  )
  return expectTopRow(page, index, rowHeight)
}

/** The row just below the top bar is row `index`, drawn at its place and at the given height. */
async function expectTopRow(page: Page, index: number, rowHeight: number) {
  const topRow = () =>
    scroller(page).evaluate((el) => {
      const bar = el.querySelector('.top-bar')!.getBoundingClientRect()
      const list = el.querySelector('.song-list')!.getBoundingClientRect()
      const row = document.elementFromPoint(bar.left + 200, bar.bottom + 2)?.closest('li')
      if (!row) return null
      const rect = row.getBoundingClientRect()
      return {
        offset: Math.round(rect.top - list.top),
        height: Math.round(rect.height),
        // Nothing in the row is cut off.
        fits: row.scrollHeight <= row.clientHeight,
        title: row.querySelector('.song-title')?.textContent,
      }
    })
  await expect.poll(topRow).toMatchObject({ offset: index * rowHeight, height: rowHeight, fits: true })
  return (await topRow())!.title
}

test.describe('REQ-UI-006: text size and list density', () => {
  test('the options are in Settings → Appearance, apply at once and persist after a reload', async ({ page }) => {
    await installFsStubs(page)
    await page.goto('/')
    await openSettings(page)
    await expect(textSize(page).getByRole('radio', { name: 'Normal' })).toBeChecked()
    await expect(density(page).getByRole('radio', { name: 'Comfortable' })).toBeChecked()
    const normal = await rootFontSize(page)
    expect(normal).toBe(16)
    const playerHeight = (await player(page).boundingBox())!.height

    await textSize(page).getByText('Large', { exact: true }).click()
    await expect.poll(() => rootFontSize(page)).toBe(18)
    await textSize(page).getByText('Larger', { exact: true }).click()
    await expect.poll(() => rootFontSize(page)).toBe(20)
    // Controls grow with the text: the player bar too.
    expect((await player(page).boundingBox())!.height).toBeCloseTo(playerHeight * 1.25, 0)
    await density(page).getByText('Compact', { exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')

    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'larger')
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
    expect(await rootFontSize(page)).toBe(20)
    await openSettings(page)
    await expect(textSize(page).getByRole('radio', { name: 'Larger' })).toBeChecked()
    await expect(density(page).getByRole('radio', { name: 'Compact' })).toBeChecked()

    await textSize(page).getByText('Normal', { exact: true }).click()
    await density(page).getByText('Comfortable', { exact: true }).click()
    await expect.poll(() => rootFontSize(page)).toBe(16)
    await expect(page.locator('html')).toHaveAttribute('data-density', 'comfortable')
  })

  test('the text size is set before the app runs', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('local-tune:text-size', 'large')
      localStorage.setItem('local-tune:density', 'compact')
    })
    // Without the app's script, only the inline script in index.html can set the attributes.
    await page.route('**/src/main.tsx', (route) => route.abort())
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-text-size', 'large')
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')
  })

  test('a long virtualized list keeps its rows in place and scrolls to the right row after each change', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await addFixtureLibrary(page)
    await addBulkSongs(page)
    await openSongs(page)
    await expect(page.locator('.view-count')).toHaveText(`(${TOTAL.toLocaleString('en-US')})`)

    // Comfortable, Normal: 68px rows.
    const row300 = await scrollToRow(page, 300, 68)

    // Changed while the list is shown (here from another tab): the same row stays at the top, at its new height.
    const change = (key: string, value: string) =>
      page.evaluate(
        ([key, value]) => {
          localStorage.setItem(key, value)
          window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }))
        },
        [key, value],
      )
    await change('local-tune:density', 'compact')
    expect(await expectTopRow(page, 300, 48)).toBe(row300)
    await change('local-tune:text-size', 'larger')
    expect(await expectTopRow(page, 300, 60)).toBe(row300)
    await change('local-tune:density', 'comfortable')
    expect(await expectTopRow(page, 300, 85)).toBe(row300)

    // Changed in Settings: back on the list, rows can be scrolled to and the last one is reachable.
    await openSettings(page)
    await textSize(page).getByText('Large', { exact: true }).click()
    await density(page).getByText('Compact', { exact: true }).click()
    await openSongs(page)
    const rowHeight = Math.round(3 * 18)
    expect(await scrollToRow(page, 450, rowHeight)).not.toBe(row300)
    await scroller(page).evaluate((el) => (el.scrollTop = el.scrollHeight))
    const last = songList(page).getByRole('listitem').last()
    await expect(last).toBeInViewport()
    expect(await scroller(page).evaluate((el) => el.scrollHeight)).toBeGreaterThanOrEqual(TOTAL * rowHeight)
  })

  test('nothing overflows the narrowest window at "Larger"', async ({ page }) => {
    // The narrowest window with the sidebar layout; at 640px and below the phone layout takes over (REQ-UI-012).
    await page.setViewportSize({ width: 641, height: 720 })
    await addFixtureLibrary(page)
    await page.evaluate(() => {
      localStorage.setItem('local-tune:text-size', 'larger')
      localStorage.setItem('local-tune:density', 'compact')
    })
    await page.reload()
    expect(await rootFontSize(page)).toBe(20)
    // A song is loaded, so the player bar shows its title and every control.
    await openSongs(page)
    await songList(page).getByRole('listitem').first().dblclick()

    for (const view of ['Songs', 'Albums', 'Artists', 'Playlists', 'Sources', 'Settings']) {
      await nav(page).getByRole('button', { name: view, exact: true }).click()
      await expect(page.getByRole('heading', { name: view, level: 1 })).toBeVisible()
      const problems = await page.evaluate(() => {
        const found: string[] = []
        const width = document.documentElement.clientWidth
        if (document.documentElement.scrollWidth > width) found.push(`page scrolls sideways (${document.documentElement.scrollWidth}px)`)
        // Buttons and inputs: inside the window, and not on top of one another in the player bar.
        const controls = [...document.querySelectorAll<HTMLElement>('button, input, [role="radiogroup"]')].filter(
          (el) => el.checkVisibility() && el.getBoundingClientRect().width > 0 && !el.closest('.queue-panel, .lyrics-panel, .now-playing-panel, .song-scroll, .library-scroll'),
        )
        for (const el of controls) {
          const r = el.getBoundingClientRect()
          if (r.left < -0.5 || r.right > width + 0.5) found.push(`${el.getAttribute('aria-label') ?? el.textContent} is cut off`)
        }
        // The queue, lyrics (REQ-LYR-001) and Now playing (REQ-UI-018) panels are overlays, not part of the bar.
        const bar = [...document.querySelectorAll<HTMLElement>('[aria-label="Player"] :is(button, input)')].filter(
          (el) => el.checkVisibility() && !el.closest('.queue-panel, .lyrics-panel, .now-playing-panel'),
        )
        for (const [i, a] of bar.entries())
          for (const b of bar.slice(i + 1)) {
            const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()]
            if (p.left < q.right - 0.5 && q.left < p.right - 0.5 && p.top < q.bottom - 0.5 && q.top < p.bottom - 0.5)
              found.push(`${a.getAttribute('aria-label')} overlaps ${b.getAttribute('aria-label')}`)
          }
        return found
      })
      expect(problems, view).toEqual([])
    }
  })
})
