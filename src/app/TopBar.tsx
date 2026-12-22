import { useEffect, type ReactNode } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from '../ui/icons'
import { NAVIGATION_SHORTCUTS, navigationStore, useNavigation } from './navigation'
import { setPageBarSlot } from './pageBar'

/**
 * The bar at the top of the main area: Back and Next on the left, the search field (when the page has one) in the
 * middle. It stays at the top while the page scrolls, blurring what passes under it (REQ-UI-022). Under it, a page
 * can show a slim bar of its own (REQ-UI-019).
 *
 * @requirement REQ-UI-019
 * @requirement REQ-UI-021
 * @requirement REQ-UI-022
 * @see docs/srs/07-ui.md
 */
export function TopBar({ children }: { children?: ReactNode }) {
  const canGoBack = useNavigation((s) => s.history.length > 0)
  const canGoNext = useNavigation((s) => s.forward.length > 0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return
      const shortcut = NAVIGATION_SHORTCUTS.find((s) => s.keys[1] === e.key)
      if (!shortcut) return
      e.preventDefault()
      shortcut.run()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="top-bar">
      <div className="history-buttons">
        <button
          type="button"
          className="icon-button history-button"
          aria-label="Back"
          title="Back"
          disabled={!canGoBack}
          onClick={() => navigationStore.getState().back()}
        >
          <ChevronLeftIcon size={22} />
        </button>
        <button
          type="button"
          className="icon-button history-button history-next"
          aria-label="Next"
          title="Next"
          disabled={!canGoNext}
          onClick={() => navigationStore.getState().next()}
        >
          <ChevronRightIcon size={22} />
        </button>
      </div>
      <div className="top-bar-center">{children}</div>
      <div className="page-bar-slot" ref={setPageBarSlot} />
    </div>
  )
}
