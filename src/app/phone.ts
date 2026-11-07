import { useSyncExternalStore } from 'react'

/**
 * Whether the window is phone-sized: the bottom tab bar, compact player and phone song lists take over.
 * Same breakpoint as `src/ui/mobile.css`.
 *
 * @requirement REQ-UI-012
 * @see docs/srs/07-ui.md
 */
export const PHONE_QUERY = '(max-width: 640px)'

function phoneMedia(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : undefined
}

function subscribe(onChange: () => void) {
  const media = phoneMedia()
  media?.addEventListener('change', onChange)
  return () => media?.removeEventListener('change', onChange)
}

const isPhone = () => phoneMedia()?.matches ?? false

export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, isPhone, () => false)
}
