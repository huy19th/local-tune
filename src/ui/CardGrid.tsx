import { useVirtualizer } from '@tanstack/react-virtual'
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { cardGridMetrics, useDisplayMetrics } from '../app/display'
import { usePageScroll } from './usePageScroll'

/**
 * A grid of square-cover cards that fills the width, virtualised by row (REQ-NFR-003). `scroll` keeps the
 * scroll position while the user visits a detail page and comes back — unless `filter` (the search the
 * items are filtered by, REQ-LIB-007) changed meanwhile; a new filter starts the grid at the top.
 *
 * Card sizes and gaps follow the text size and density options. The grid scrolls with its page (REQ-UI-022).
 *
 * @requirement REQ-UI-006
 * @requirement REQ-UI-022
 * @see docs/srs/07-ui.md
 */
export function CardGrid<T>({
  items,
  label,
  getKey,
  renderCard,
  scroll,
  filter = '',
}: {
  items: readonly T[]
  label: string
  getKey: (item: T) => string
  renderCard: (item: T, coverSize: number) => ReactNode
  scroll: { offset: number; filter?: string }
  filter?: string
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLUListElement>(null)
  const page = usePageScroll(gridRef)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const { density, remPx } = useDisplayMetrics()
  const { minCardWidth, gap, textHeight } = cardGridMetrics(density, remPx)
  const columns = Math.max(1, Math.floor((width + gap) / (minCardWidth + gap)))
  const cardWidth = Math.max(minCardWidth, Math.floor((width - gap * (columns - 1)) / columns))
  const rowHeight = cardWidth + textHeight + gap

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual returns fresh functions each render
  const virtualizer = useVirtualizer({
    count: width ? Math.ceil(items.length / columns) : 0,
    getScrollElement: () => page.element,
    estimateSize: () => rowHeight,
    overscan: 3,
    scrollMargin: page.margin,
  })
  // Back on the grid: return to where the user was, once the grid has its full height.
  const restored = useRef(false)
  const gridReady = width > 0
  const scroller = page.element
  useLayoutEffect(() => {
    if (!gridReady || !scroller) return
    const sameFilter = (scroll.filter ?? '') === filter
    if (!restored.current) {
      restored.current = true
      scroller.scrollTop = sameFilter ? scroll.offset : 0
    } else if (!sameFilter) {
      scroller.scrollTop = 0
    }
    scroll.filter = filter
  }, [gridReady, scroll, filter, scroller])
  useEffect(() => {
    if (!scroller) return
    // Not before the grid is back where it was: the page starts each route at the top (Shell).
    const remember = () => {
      if (restored.current) scroll.offset = scroller.scrollTop
    }
    scroller.addEventListener('scroll', remember, { passive: true })
    return () => scroller.removeEventListener('scroll', remember)
  }, [scroller, scroll])
  useLayoutEffect(() => virtualizer.measure(), [virtualizer, rowHeight])

  return (
    <div className="library-scroll" ref={scrollRef}>
      <ul aria-label={label} className="card-grid" ref={gridRef} style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().flatMap((row) =>
          items.slice(row.index * columns, (row.index + 1) * columns).map((item, column) => (
            <li
              key={getKey(item)}
              style={{ width: cardWidth, transform: `translate(${column * (cardWidth + gap)}px, ${row.start - page.margin}px)` }}
            >
              {renderCard(item, cardWidth)}
            </li>
          )),
        )}
      </ul>
    </div>
  )
}

/**
 * A cover with a title and a muted subtitle under it. The title is the card's button and its click area covers the
 * whole card, so the subtitle and `coverAction` can hold buttons of their own (an artist link, Play).
 *
 * Hovering the card highlights it, drawn outside its box so the grid doesn't move; hovering the title shows it in full
 * as a tooltip.
 *
 * @requirement REQ-UI-030
 * @see docs/srs/07-ui.md
 */
export function Card({
  cover,
  coverAction,
  title,
  subtitle,
  onClick,
  onContextMenu,
  className = '',
}: {
  cover: ReactNode
  /** Shown over the bottom right of the cover, e.g. an album's Play button (REQ-LIB-012). */
  coverAction?: ReactNode
  title: string
  subtitle: ReactNode
  onClick: () => void
  /** A right-click on the card (REQ-LIB-009). */
  onContextMenu?: (e: MouseEvent<HTMLElement>) => void
  className?: string
}) {
  return (
    <div className={`card ${className}`} onContextMenu={onContextMenu}>
      <div className="card-cover">
        {cover}
        {coverAction}
      </div>
      <button type="button" className="card-open" onClick={onClick}>
        <span className="card-title" title={title}>
          {title}
        </span>
      </button>
      <span className="card-subtitle muted">{subtitle}</span>
    </div>
  )
}
