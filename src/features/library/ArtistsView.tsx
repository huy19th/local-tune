import { useVirtualizer } from '@tanstack/react-virtual'
import { useLayoutEffect, useRef } from 'react'
import { navigationStore } from '../../app/navigation'
import { Cover } from '../../ui/Cover'
import { useSources } from '../sources/store'
import { countsOf } from './helpers'
import { useArtists, useLibrary } from './store'
import { AddFolderPrompt } from './TrackList'

const ROW_HEIGHT = 60

/** Scroll position, kept while the user visits an album or artist page and comes back. */
let savedOffset = 0

/**
 * Alphabetical list of all artists with their album and song counts, virtualised.
 *
 * @requirement REQ-LIB-006
 * @see docs/srs/02-library.md
 */
export function ArtistsView() {
  const artists = useArtists()
  const hasSources = useSources((s) => s.sources.length > 0)
  const scanning = useLibrary((s) => Object.values(s.bySource).some((l) => l.scanning))

  const scrollRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual returns fresh functions each render
  const virtualizer = useVirtualizer({
    count: artists.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  })
  // Back on the list: return to where the user was, once the list has its full height.
  const restored = useRef(false)
  const listReady = artists.length > 0
  useLayoutEffect(() => {
    if (restored.current || !listReady || !scrollRef.current) return
    restored.current = true
    scrollRef.current.scrollTop = savedOffset
  }, [listReady])

  if (!hasSources) return <AddFolderPrompt headingId="artists-heading" title="Artists" what="artists" />

  return (
    <section className="library-view" aria-labelledby="artists-heading">
      <header className="view-header">
        <h1 id="artists-heading">Artists</h1>
        <span className="muted">
          {artists.length.toLocaleString()} {artists.length === 1 ? 'artist' : 'artists'}
          {scanning && ' · scanning…'}
        </span>
      </header>

      {artists.length === 0 ? (
        <p className="muted">{scanning ? 'Scanning your music…' : 'No artists found in your music folders.'}</p>
      ) : (
        <div className="library-scroll" ref={scrollRef} onScroll={(e) => (savedOffset = e.currentTarget.scrollTop)}>
          <ul aria-label="Artists" className="artist-list" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((item) => {
              const artist = artists[item.index]!
              return (
                <li key={artist.key} style={{ transform: `translateY(${item.start}px)`, height: ROW_HEIGHT }}>
                  <button
                    type="button"
                    className="artist-row"
                    onClick={() => navigationStore.getState().open({ view: 'Artists', artistKey: artist.key })}
                  >
                    <Cover coverId={artist.albums.find((a) => a.coverId)?.coverId} size={44} />
                    <span className="artist-name">{artist.name}</span>
                    <span className="muted">{countsOf(artist.albums.length, artist.songs.length)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
