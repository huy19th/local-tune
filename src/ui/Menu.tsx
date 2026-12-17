import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { MenuPoint } from './contextMenu'

/**
 * A popup menu next to the button that opened it, while it is mounted: fixed position in a portal, so scrolling
 * lists and row overflow don't clip it. Focus stays on the button, and items are chosen with the mouse or by touch.
 * Escape, Tab, a click elsewhere, a resize or scrolling the button away close it. Opened by a right-click (`at`), it
 * shows at the pointer, and `anchor` is the row or card that was clicked.
 */
export function PopupMenu({
  anchor,
  at,
  label,
  onClose,
  children,
}: {
  anchor: RefObject<HTMLElement | null>
  /** Where to show the menu (its top-left corner), instead of next to `anchor`. */
  at?: MenuPoint
  /** Accessible name of the menu. */
  label: string
  onClose: () => void
  /** The items: elements with `role="menuitem"` or `role="menuitemradio"`. */
  children: ReactNode
}) {
  const menuRef = useRef<HTMLDivElement>(null)
  /** Where the button was when the menu was placed. */
  const anchorAt = useRef({ top: 0, left: 0 })
  const close = useRef(onClose)
  useLayoutEffect(() => {
    close.current = onClose
  })

  // Placed before it is painted.
  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu || !anchor.current) return
    const rect = anchor.current.getBoundingClientRect()
    anchorAt.current = { top: rect.top, left: rect.left }
    if (at) {
      // At the pointer, kept inside the window: flipped left or up where there's no room.
      const { offsetWidth: width, offsetHeight: height } = menu
      const left = at.x + width + 8 > window.innerWidth ? at.x - width : at.x
      const top = at.y + height + 8 > window.innerHeight ? at.y - height : at.y
      menu.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`
      menu.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`
      return
    }
    const below = rect.bottom < window.innerHeight * 0.6
    // Lined up with the button's right edge, but kept off the window's left edge: a button near it (REQ-UI-012: the
    // phone player sheet) would otherwise push a wide menu off the screen.
    const right = Math.min(window.innerWidth - rect.right, window.innerWidth - menu.offsetWidth - 8)
    menu.style.right = `${Math.max(8, right)}px`
    if (below) menu.style.top = `${rect.bottom + 4}px`
    else menu.style.bottom = `${window.innerHeight - rect.top + 4}px`
  }, [anchor, at])

  useEffect(() => {
    const closeOnPointer = (e: Event) => {
      const target = e.target as Node
      // A menu at the pointer closes on a click anywhere else, its row or card too.
      if (menuRef.current?.contains(target) || (!at && anchor.current?.contains(target))) return
      close.current()
    }
    // Only scrolling that moved the button leaves the menu in the wrong place. Scroll events arrive a frame
    // late, so the one from scrolling the button into view can come after the menu opened: compare positions.
    const closeOnScroll = () => {
      const rect = anchor.current?.getBoundingClientRect()
      const { top, left } = anchorAt.current
      if (!rect || Math.abs(rect.top - top) > 1 || Math.abs(rect.left - left) > 1) close.current()
    }
    const closeOnResize = () => close.current()
    const closeOnKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Tab') return
      // Escape closes only the menu, not a dialog it is in (REQ-UI-012: the phone player sheet).
      if (e.key === 'Escape') e.preventDefault()
      close.current()
      // Tab isn't prevented, so the browser then moves on from the button: to the element next to it.
      anchor.current?.focus()
    }
    document.addEventListener('keydown', closeOnKey)
    document.addEventListener('pointerdown', closeOnPointer)
    window.addEventListener('scroll', closeOnScroll, true)
    window.addEventListener('resize', closeOnResize)
    return () => {
      document.removeEventListener('keydown', closeOnKey)
      document.removeEventListener('pointerdown', closeOnPointer)
      window.removeEventListener('scroll', closeOnScroll, true)
      window.removeEventListener('resize', closeOnResize)
    }
  }, [anchor, at])

  // In a modal dialog (REQ-UI-012: the phone player sheet), inside it: the rest of the page is inert under it.
  // The button is mounted before its menu opens.
  const container = anchor.current?.closest('dialog') ?? document.body
  return createPortal(
    <div ref={menuRef} className="menu" role="menu" aria-label={label}>
      {children}
    </div>,
    container,
  )
}
