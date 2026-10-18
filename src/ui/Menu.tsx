import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'

/**
 * A popup menu next to the button that opened it, while it is mounted: fixed position in a portal, so scrolling
 * lists and row overflow don't clip it. Focuses its first item; arrow keys move between items; Escape, Tab, a
 * click elsewhere, a resize or scrolling the button away close it.
 */
export function PopupMenu({
  anchor,
  label,
  onClose,
  children,
}: {
  anchor: RefObject<HTMLElement | null>
  /** Accessible name of the menu. */
  label: string
  onClose: () => void
  /** The items: elements with `role="menuitem"`. */
  children: ReactNode
}) {
  const menuRef = useRef<HTMLDivElement>(null)
  /** Where the button was when the menu was placed. */
  const anchorAt = useRef({ top: 0, left: 0 })
  const close = useRef(onClose)
  useLayoutEffect(() => {
    close.current = onClose
  })

  // Placed before it is painted, then focused; preventScroll, or focusing could scroll the page — which closes
  // the menu.
  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu || !anchor.current) return
    const rect = anchor.current.getBoundingClientRect()
    anchorAt.current = { top: rect.top, left: rect.left }
    const below = rect.bottom < window.innerHeight * 0.6
    menu.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`
    if (below) menu.style.top = `${rect.bottom + 4}px`
    else menu.style.bottom = `${window.innerHeight - rect.top + 4}px`
    menu.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
  }, [anchor])

  useEffect(() => {
    const closeOnPointer = (e: Event) => {
      const target = e.target as Node
      if (menuRef.current?.contains(target) || anchor.current?.contains(target)) return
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
    document.addEventListener('pointerdown', closeOnPointer)
    window.addEventListener('scroll', closeOnScroll, true)
    window.addEventListener('resize', closeOnResize)
    return () => {
      document.removeEventListener('pointerdown', closeOnPointer)
      window.removeEventListener('scroll', closeOnScroll, true)
      window.removeEventListener('resize', closeOnResize)
    }
  }, [anchor])

  const onKeyDown = (e: React.KeyboardEvent) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    const index = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape') {
      onClose()
      anchor.current?.focus()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      items[(index + step + items.length) % items.length]?.focus()
    } else if (e.key === 'Tab') {
      onClose()
    }
  }

  return createPortal(
    <div ref={menuRef} className="menu" role="menu" aria-label={label} onKeyDown={onKeyDown}>
      {children}
    </div>,
    document.body,
  )
}
