import { useVirtualizer } from '@tanstack/react-virtual'
import { useLayoutEffect, useRef, useState } from 'react'
import { navigationStore } from '../../app/navigation'
import { Cover } from '../../ui/Cover'
import { useSources } from '../sources/store'
import type { Album } from './grouping'
import { useAlbums, useLibrary } from './store'
import { AddFolderPrompt } from './TrackList'

const MIN_CARD_WIDTH = 160
const GAP = 20
/** Height of the name + artist lines under a card's cover. */
const CARD_TEXT_HEIGHT = 52

/** Scroll position, kept while the user visits an album or artist page and comes back. */
let savedOffset = 0

/**
 * Grid of all albums, virtualised by row.
 *
 * @requirement REQ-LIB-005
 * @see docs/srs/02-library.md
 */
export function AlbumsView() {
  const albums = useAlbums()
  const hasSources = useSources((s) => s.sources.length > 0)
  const scanning = useLibrary((s) => Object.values(s.bySource).some((l) => l.scanning))

  const showGrid = hasSources && albums.length > 0

  const scrollRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const observer = new ResizeObserver(() => setWidth(element.clientWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }, [showGrid])

  const columns = Math.max(1, Math.floor((width + GAP) / (MIN_CARD_WIDTH + GAP)))
  const cardWidth = Math.max(MIN_CARD_WIDTH, Math.floor((width - GAP * (columns - 1)) / columns))
  const rowHeight = cardWidth + CARD_TEXT_HEIGHT + GAP

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual returns fresh functions each render
  const virtualizer = useVirtualizer({
    count: width ? Math.ceil(albums.length / columns) : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: 3,
  })
  // Back on the list: return to where the user was, once the list has its full height.
  const restored = useRef(false)
  const listReady = width > 0
  useLayoutEffect(() => {
    if (restored.current || !listReady || !scrollRef.current) return
    restored.current = true
    scrollRef.current.scrollTop = savedOffset
  }, [listReady])
  useLayoutEffect(() => virtualizer.measure(), [virtualizer, rowHeight])

  if (!hasSources) return <AddFolderPrompt headingId="albums-heading" title="Albums" what="albums" />

  return (
    <section className="library-view" aria-labelledby="albums-heading">
      <header className="view-header">
        <h1 id="albums-heading">Albums</h1>
        <span className="muted">
          {albums.length.toLocaleString()} {albums.length === 1 ? 'album' : 'albums'}
          {scanning && ' · scanning…'}
        </span>
      </header>

      {albums.length === 0 ? (
        <p className="muted">{scanning ? 'Scanning your music…' : 'No albums found in your music folders.'}</p>
      ) : (
        <div className="library-scroll" ref={scrollRef} onScroll={(e) => (savedOffset = e.currentTarget.scrollTop)}>
          <ul aria-label="Albums" className="album-grid" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().flatMap((row) =>
              albums.slice(row.index * columns, (row.index + 1) * columns).map((album, column) => (
                <li
                  key={album.key}
                  style={{
                    width: cardWidth,
                    transform: `translate(${column * (cardWidth + GAP)}px, ${row.start}px)`,
                  }}
                >
                  <AlbumCard album={album} coverSize={cardWidth} />
                </li>
              )),
            )}
          </ul>
        </div>
      )}
    </section>
  )
}

/** An album's cover, name and artist; opens the album page. */
export function AlbumCard({ album, coverSize, subtitle }: { album: Album; coverSize: number; subtitle?: string }) {
  return (
    <button
      type="button"
      className="album-card"
      onClick={() => navigationStore.getState().open({ view: 'Albums', albumKey: album.key })}
    >
      <Cover coverId={album.coverId} size={coverSize} />
      <span className="album-card-name">{album.name}</span>
      <span className="album-card-artist muted">{subtitle ?? album.artist}</span>
    </button>
  )
}
