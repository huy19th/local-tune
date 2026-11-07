import type { RegisterSWOptions } from 'vite-plugin-pwa/types'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  dismissUpdate,
  registerServiceWorker,
  reloadToUpdate,
  UPDATE_CHECK_MS,
  updateStore,
  type ServiceWorkerContainerLike,
} from './serviceWorker'

/** A fake `navigator.serviceWorker` whose controller can be swapped, firing `controllerchange`. */
function fakeContainer(controlled: boolean) {
  const target = new EventTarget()
  const container = {
    controller: (controlled ? {} : null) as ServiceWorker | null,
    addEventListener: target.addEventListener.bind(target),
  }
  return {
    container: container as unknown as ServiceWorkerContainerLike,
    takeOver: () => {
      container.controller = {} as ServiceWorker
      target.dispatchEvent(new Event('controllerchange'))
    },
  }
}

function setup({ controlled = true } = {}) {
  let options: RegisterSWOptions = {}
  const update = vi.fn(async () => {})
  const registerSW = vi.fn((o: RegisterSWOptions) => {
    options = o
    return update
  })
  const reload = vi.fn()
  const sw = fakeContainer(controlled)
  registerServiceWorker({ registerSW, reload, container: sw.container })
  return { options, update, reload, takeOver: sw.takeOver }
}

beforeEach(() => updateStore.setState({ updateReady: false }))
afterEach(() => vi.useRealTimers())

describe('REQ-UI-011: install as an app and work offline (update flow)', () => {
  it('says a new version is ready, without reloading or activating it', () => {
    const { options, update, reload } = setup()
    expect(updateStore.getState().updateReady).toBe(false)
    options.onNeedRefresh!()
    expect(updateStore.getState().updateReady).toBe(true)
    expect(update).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('"Reload" activates the waiting version, and reloads once it has taken over', () => {
    const { options, update, reload, takeOver } = setup()
    options.onNeedRefresh!()
    reloadToUpdate()
    expect(update).toHaveBeenCalledOnce()
    expect(reload).not.toHaveBeenCalled()
    takeOver()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('doesn’t reload a window when the new version was activated from another window', () => {
    const { options, update, reload, takeOver } = setup()
    options.onNeedReload!() // the plugin's own reload is turned off
    takeOver()
    expect(reload).not.toHaveBeenCalled()
    expect(updateStore.getState().updateReady).toBe(true)

    // "Reload" in this window then just reloads: the new version already runs it.
    reloadToUpdate()
    expect(reload).toHaveBeenCalledOnce()
    expect(update).not.toHaveBeenCalled()
  })

  it('doesn’t treat the first visit’s service worker taking control as an update', () => {
    const { reload, takeOver } = setup({ controlled: false })
    takeOver()
    expect(updateStore.getState().updateReady).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('"Later" hides the message', () => {
    const { options } = setup()
    options.onNeedRefresh!()
    dismissUpdate()
    expect(updateStore.getState().updateReady).toBe(false)
  })

  it('checks for a new version every hour while online', () => {
    vi.useFakeTimers()
    const { options } = setup()
    const registration = { update: vi.fn(() => Promise.resolve()) }
    options.onRegisteredSW!('/sw.js', registration as unknown as ServiceWorkerRegistration)
    vi.advanceTimersByTime(UPDATE_CHECK_MS)
    expect(registration.update).toHaveBeenCalledOnce()

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    vi.advanceTimersByTime(UPDATE_CHECK_MS)
    expect(registration.update).toHaveBeenCalledOnce()
    vi.restoreAllMocks()
  })
})
