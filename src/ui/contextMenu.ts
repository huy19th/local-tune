import type { MouseEvent } from 'react'
import { PHONE_QUERY } from '../app/phone'

/** A point in the window, e.g. where a right-click happened. */
export interface MenuPoint {
  x: number
  y: number
}

/**
 * For a right-click that opens the app's own menu (REQ-LIB-009): prevents the browser's menu and returns where the
 * pointer is. Null, leaving the browser's menu alone, for a long press on a touch screen and in phone-sized windows.
 *
 * @requirement REQ-LIB-009
 * @see docs/srs/02-library.md
 */
export function contextMenuPoint(e: MouseEvent): MenuPoint | null {
  const pointerType = (e.nativeEvent as PointerEvent).pointerType
  if (pointerType === 'touch' || pointerType === 'pen') return null
  if (typeof window.matchMedia === 'function' && window.matchMedia(PHONE_QUERY).matches) return null
  e.preventDefault()
  return { x: e.clientX, y: e.clientY }
}
