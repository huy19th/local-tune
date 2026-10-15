import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

const measure = (element: HTMLElement) =>
  element.style.setProperty('--scrollbar-width', `${element.offsetWidth - element.clientWidth}px`)

/**
 * Sets `--scrollbar-width` on a scroll container: the width of its scrollbar, 0 with none (or an overlay
 * one). Lists that scroll with their scrollbar at the page edge use it to end their rows where the page
 * content ends (see `styles.css`). Measured after every render (the content may have grown or shrunk) and
 * whenever the container resizes; the element may mount after the component does.
 */
export function useScrollbarWidth(ref: RefObject<HTMLElement | null>) {
  const observed = useRef<{ element: HTMLElement; observer: ResizeObserver } | null>(null)
  useLayoutEffect(() => {
    const element = ref.current
    if (element) measure(element)
    if (observed.current?.element === element) return
    observed.current?.observer.disconnect()
    observed.current = null
    if (element) {
      const observer = new ResizeObserver(() => measure(element))
      observer.observe(element)
      observed.current = { element, observer }
    }
  })
  useEffect(() => () => observed.current?.observer.disconnect(), [])
}
