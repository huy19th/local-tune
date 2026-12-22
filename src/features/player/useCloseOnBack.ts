import { useEffect, useRef } from 'react'

/**
 * While `open`, the browser's back button (an extra history entry) calls `close`; closing otherwise takes
 * that entry away again.
 *
 * @requirement REQ-UI-026
 * @see docs/srs/07-ui.md
 */
export function useCloseOnBack(open: boolean, close: () => void) {
  const closeRef = useRef(close)
  useEffect(() => {
    closeRef.current = close
  })
  useEffect(() => {
    if (!open) return
    history.pushState({ playerSheet: true }, '')
    const onPopState = () => closeRef.current()
    window.addEventListener('popstate', onPopState)
    return () => {
      window.removeEventListener('popstate', onPopState)
      if ((history.state as { playerSheet?: boolean } | null)?.playerSheet) history.back()
    }
  }, [open])
}
