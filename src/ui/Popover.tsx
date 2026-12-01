import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'

/**
 * A non-modal popup with its own controls, next to the button that opened it (like `PopupMenu`, but a dialog the
 * user works in): focus moves into it when it opens and back to the button when Escape closes it. Escape, a click
 * elsewhere, a resize or scrolling the button away close it. In phone-sized windows it spans the window's width.
 *
 * @requirement REQ-AUD-003
 * @see docs/srs/09-audio.md
 */
export function Popover({
  anchor,
  label,
  onClose,
  className,
  children,
}: {
  anchor: RefObject<HTMLElement | null>
  /** Accessible name of the popup. */
  label: string
  onClose: () => void
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const anchorAt = useRef({ top: 0, left: 0 })
  const close = useRef(onClose)
  useLayoutEffect(() => {
    close.current = onClose
  })

  // Placed before it is painted: above the button when it is low in the window (the player bar), else below.
  useLayoutEffect(() => {
    const popup = ref.current
    if (!popup || !anchor.current) return
    const rect = anchor.current.getBoundingClientRect()
    anchorAt.current = { top: rect.top, left: rect.left }
    const right = Math.min(window.innerWidth - rect.right, window.innerWidth - popup.offsetWidth - 8)
    popup.style.right = `${Math.max(8, right)}px`
    if (rect.bottom < window.innerHeight * 0.5) popup.style.top = `${rect.bottom + 6}px`
    else popup.style.bottom = `${window.innerHeight - rect.top + 6}px`
    popup.querySelector<HTMLElement>('button, input, select, [tabindex]')?.focus()
  }, [anchor])

  useEffect(() => {
    const closeOnPointer = (e: Event) => {
      const target = e.target as Node
      if (ref.current?.contains(target) || anchor.current?.contains(target)) return
      close.current()
    }
    const closeOnScroll = (e: Event) => {
      if (ref.current?.contains(e.target as Node)) return
      const rect = anchor.current?.getBoundingClientRect()
      const { top, left } = anchorAt.current
      if (!rect || Math.abs(rect.top - top) > 1 || Math.abs(rect.left - left) > 1) close.current()
    }
    const closeOnResize = () => close.current()
    const closeOnKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Escape closes only the popup, not a dialog it is in (REQ-UI-012: the phone player sheet).
      e.preventDefault()
      close.current()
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
  }, [anchor])

  const container = anchor.current?.closest('dialog') ?? document.body
  return createPortal(
    <div ref={ref} className={className ? `popover ${className}` : 'popover'} role="dialog" aria-label={label}>
      {children}
    </div>,
    container,
  )
}
