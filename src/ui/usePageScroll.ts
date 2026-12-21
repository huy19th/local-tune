import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

/** The element the page scrolls in: the main area (REQ-UI-022), or the document outside the app shell. */
export function scrollParentOf(element: Element): HTMLElement {
  return element.closest<HTMLElement>('.main') ?? (document.scrollingElement as HTMLElement) ?? document.documentElement
}

/**
 * How far down the page's scroll element content starts to show: the bottom of the sticky top bar (REQ-UI-021), 0
 * without one. The row "at the top" of a list is the one just below it.
 */
export function visibleTopOf(scroller: HTMLElement): number {
  const bar = scroller.querySelector(':scope > .top-bar')
  if (!bar) return 0
  return Math.max(0, bar.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top)
}

/** Where `list` starts in the content of the page's scroll element. */
export function offsetInPage(list: Element, scroller: HTMLElement): number {
  return Math.round(list.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop)
}

interface PageScroll {
  element: HTMLElement | null
  margin: number
}

/**
 * For a virtual list or grid inside a page that scrolls as a whole (REQ-UI-022): the page's scroll element and how
 * far below the top of its content the list starts (TanStack Virtual's `scrollMargin`). Measured after every render
 * and whenever the page resizes, since headers above the list can change height. (When they do, the browser's scroll
 * anchoring keeps the rows in view where they are.)
 *
 * @requirement REQ-UI-022
 * @see docs/srs/07-ui.md
 */
export function usePageScroll(listRef: RefObject<HTMLElement | null>): PageScroll {
  const [state, setState] = useState<PageScroll>({ element: null, margin: 0 })
  const shown = useRef<PageScroll>(state)

  const update = () => {
    const list = listRef.current
    if (!list) return
    const element = scrollParentOf(list)
    const margin = offsetInPage(list, element)
    const before = shown.current
    if (before.element === element && before.margin === margin) return
    shown.current = { element, margin }
    setState(shown.current)
  }

  // The page's content (headers above the list) and the window can change size without a render here: watch the
  // page and everything in it, as it is after each render (pages and banners come and go).
  const observer = useRef<ResizeObserver | null>(null)
  useLayoutEffect(() => {
    update()
    const element = shown.current.element
    if (!element) return
    observer.current ??= new ResizeObserver(update)
    observer.current.observe(element)
    for (const child of element.children) observer.current.observe(child)
  })
  useLayoutEffect(() => () => observer.current?.disconnect(), [])

  return state
}
