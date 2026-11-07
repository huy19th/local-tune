import { useCallback, useEffect, useState } from 'react'
import { booleanPreference, usePreference } from './preferences'

/**
 * Collapsed / expanded state of the sidebar.
 *
 * Wide windows use the user's saved choice (localStorage, default expanded). Narrow windows start
 * collapsed; toggling there lasts until the window crosses the breakpoint and is not saved.
 *
 * @requirement REQ-UI-001
 * @see docs/srs/07-ui.md
 */

/** The saved choice for wide windows, through the shared preferences helper (REQ-UI-004). */
const SIDEBAR_COLLAPSED = booleanPreference('sidebar-collapsed', false)
export const SIDEBAR_STORAGE_KEY = SIDEBAR_COLLAPSED.key
/** Same breakpoint as the narrow-window layout in styles.css. */
export const NARROW_QUERY = '(max-width: 900px)'

function narrowMedia(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function' ? window.matchMedia(NARROW_QUERY) : undefined
}

export function useSidebarCollapsed(): [collapsed: boolean, toggle: () => void] {
  const [saved, setSaved] = usePreference(SIDEBAR_COLLAPSED)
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
    }
  }, [narrow, collapsed, setSaved])

  return [collapsed, toggle]
}
