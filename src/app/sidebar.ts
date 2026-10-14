import { useCallback, useEffect, useState } from 'react'

/**
 * Collapsed / expanded state of the sidebar.
 *
 * Wide windows use the user's saved choice (localStorage, default expanded). Narrow windows start
 * collapsed; toggling there lasts until the window crosses the breakpoint and is not saved.
 *
 * @requirement REQ-UI-001
 * @see docs/srs/07-ui.md
 */

export const SIDEBAR_STORAGE_KEY = 'local-tune:sidebar-collapsed'
/** Same breakpoint as the narrow-window layout in styles.css. */
export const NARROW_QUERY = '(max-width: 900px)'

function readSaved(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function writeSaved(collapsed: boolean) {
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed))
  } catch {
    // Storage unavailable: the choice only lasts for this page load.
  }
}

function narrowMedia(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function' ? window.matchMedia(NARROW_QUERY) : undefined
}

export function useSidebarCollapsed(): [collapsed: boolean, toggle: () => void] {
  const [saved, setSaved] = useState(readSaved)
  const [narrow, setNarrow] = useState(() => narrowMedia()?.matches ?? false)
  // Toggle made in a narrow window; null means "collapsed", the narrow default.
  const [narrowOverride, setNarrowOverride] = useState<boolean | null>(null)

  useEffect(() => {
    const media = narrowMedia()
    if (!media) return
    const onChange = () => {
      setNarrow(media.matches)
      setNarrowOverride(null)
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const collapsed = narrow ? (narrowOverride ?? true) : saved

  const toggle = useCallback(() => {
    if (narrow) {
      setNarrowOverride(!collapsed)
    } else {
      setSaved(!collapsed)
      writeSaved(!collapsed)
    }
  }, [narrow, collapsed])

  return [collapsed, toggle]
}
