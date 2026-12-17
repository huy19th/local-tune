import { useVirtualizer } from '@tanstack/react-virtual'
import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { cardGridMetrics, useDisplayMetrics } from '../app/display'
import { useScrollbarWidth } from './useScrollbarWidth'

/**
 * A grid of square-cover cards that fills the width, virtualised by row (REQ-NFR-003). `scroll` keeps the
 * scroll position while the user visits a detail page and comes back — unless `filter` (the search the
 * items are filtered by, REQ-LIB-007) changed meanwhile; a new filter starts the grid at the top.
 *
 * Card sizes and gaps follow the text size and density options.
 *
 * @requirement REQ-UI-006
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
  const [width, setWidth] = useState(0)
  useScrollbarWidth(scrollRef)
  useLayoutEffect(() => {
    const element = scrollRef.current
    if (!element) return
    // The content box: the scroller's width less its scrollbar and right padding (see useScrollbarWidth).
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
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: 3,
  })
  // Back on the grid: return to where the user was, once the grid has its full height.
  const restored = useRef(false)
  const gridReady = width > 0
  useLayoutEffect(() => {
    if (!gridReady || !scrollRef.current) return
    const sameFilter = (scroll.filter ?? '') === filter
    if (!restored.current) {
      restored.current = true
      scrollRef.current.scrollTop = sameFilter ? scroll.offset : 0
    } else if (!sameFilter) {
      scrollRef.current.scrollTop = 0
    }
    scroll.filter = filter
  }, [gridReady, scroll, filter])
  useLayoutEffect(() => virtualizer.measure(), [virtualizer, rowHeight])

  return (
    <div className="library-scroll" ref={scrollRef} onScroll={(e) => (scroll.offset = e.currentTarget.scrollTop)}>
      <ul aria-label={label} className="card-grid" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().flatMap((row) =>
          items.slice(row.index * columns, (row.index + 1) * columns).map((item, column) => (
            <li
              key={getKey(item)}
              style={{ width: cardWidth, transform: `translate(${column * (cardWidth + gap)}px, ${row.start}px)` }}
            >
              {renderCard(item, cardWidth)}
            </li>
          )),
        )}
      </ul>
    </div>
  )
}

/** A cover with a title and a muted subtitle under it. */
export function Card({
  cover,
  title,
  subtitle,
  onClick,
  onContextMenu,
  className = '',
}: {
  cover: ReactNode
  title: string
  subtitle: string
  onClick: () => void
  /** A right-click on the card (REQ-LIB-009). */
  onContextMenu?: (e: MouseEvent<HTMLButtonElement>) => void
  className?: string
}) {
  return (
    <button type="button" className={`card ${className}`} onClick={onClick} onContextMenu={onContextMenu}>
      {cover}
      <span className="card-title">{title}</span>
      <span className="card-subtitle muted">{subtitle}</span>
    </button>
  )
}
