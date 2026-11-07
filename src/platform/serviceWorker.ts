import type { RegisterSWOptions } from 'vite-plugin-pwa/types'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

/** `registerSW` from `virtual:pwa-register`; passed in so this module can be tested without the plugin. */
export type RegisterSW = (options: RegisterSWOptions) => (reloadPage?: boolean) => Promise<void>

/** The parts of `navigator.serviceWorker` used here. */
export type ServiceWorkerContainerLike = Pick<ServiceWorkerContainer, 'controller' | 'addEventListener'>

interface UpdateState {
  /** A new version of the app is installed and waiting, or already in control of this window. */
  updateReady: boolean
}

export const updateStore = createStore<UpdateState>()(() => ({ updateReady: false }))

/** How often a long-running window (e.g. the installed app, left open) checks for a new version. */
export const UPDATE_CHECK_MS = 60 * 60 * 1000

let activateUpdate: (() => Promise<void>) | undefined
let reloadPage = () => window.location.reload()
/** The user chose "Reload" in this window. */
let reloadRequested = false
/** The new version already controls this window (the user chose "Reload" in another one). */
let newVersionInControl = false
let checkTimer: ReturnType<typeof setInterval> | undefined

/**
 * Registers the service worker that makes the app installable and usable offline. A new version never
 * takes over by itself: the app says one is ready (`updateStore`) and reloads only when the user chooses
 * "Reload" in this window, so music playing here, or in another window of the app, is never cut off.
 * Does nothing on the dev server, where `registerSW` is a no-op and no service worker exists.
 *
 * @requirement REQ-UI-011
 * @see docs/srs/07-ui.md
 */
export function registerServiceWorker({
  registerSW,
  reload = () => window.location.reload(),
  container = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker,
}: {
  registerSW: RegisterSW
  reload?: () => void
  container?: ServiceWorkerContainerLike
}) {
  reloadPage = reload
  reloadRequested = false
  newVersionInControl = false
  clearInterval(checkTimer)

  // A new version takes control of every window of the app at once, when the user chose "Reload" in one of
  // them. Only that one reloads; the others keep running (and playing) and keep offering "Reload". The first
  // time a page gets a controller (first visit, clientsClaim) is not an update.
  let controller = container?.controller ?? null
  container?.addEventListener('controllerchange', () => {
    const wasControlled = controller !== null
    controller = container.controller
    if (!wasControlled) return
    if (reloadRequested) reloadPage()
    else {
      newVersionInControl = true
      updateStore.setState({ updateReady: true })
    }
  })

  const update = registerSW({
    onNeedRefresh: () => updateStore.setState({ updateReady: true }),
    // Handled by the controllerchange listener above. Without this callback, the plugin would reload every
    // window that saw the update as soon as the new version takes over.
    onNeedReload: () => {},
    onRegisteredSW: (_url, registration) => {
      if (!registration) return
      checkTimer = setInterval(() => {
        if (navigator.onLine) registration.update().catch(() => {}) // offline: try again next time
      }, UPDATE_CHECK_MS)
    },
  })
  activateUpdate = () => update(true)
}

/** "Reload": lets the new version take over, then reloads this window. */
export function reloadToUpdate() {
  if (newVersionInControl) return reloadPage()
  reloadRequested = true
  void activateUpdate?.()
}

/** Hides the message; it comes back the next time the app opens. */
export function dismissUpdate() {
  updateStore.setState({ updateReady: false })
}

export function useUpdateReady(): boolean {
  return useStore(updateStore, (s) => s.updateReady)
}
