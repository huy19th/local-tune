import { useVirtualizer } from '@tanstack/react-virtual'
import { useMemo, useRef, useState } from 'react'
import { Cover } from '../../ui/Cover'
import { formatDuration } from '../../ui/format'
import { LockIcon, PlayIcon } from '../../ui/icons'
import { playerStore, usePlayer } from '../player/player'
import { sourcesStore, useSources } from '../sources/store'
import { sortSongs, type SortKey } from './sort'
import { useLibrary } from './store'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'title', label: 'Title' },
  { key: 'artist', label: 'Artist' },
  { key: 'album', label: 'Album' },
  { key: 'addedAt', label: 'Added' },
  { key: 'duration', label: 'Time' },
]

const ROW_HEIGHT = 56

/**
 * @requirement REQ-LIB-004
 * @requirement REQ-SRC-003
 * @see docs/srs/02-library.md
 */
export function SongsView() {
  const songs = useLibrary((s) => s.songs)
  const sources = useSources((s) => s.sources)
  const scanning = useLibrary((s) => Object.values(s.bySource).some((l) => l.scanning))
  const currentId = usePlayer((s) => (s.index >= 0 ? s.queue[s.index] : undefined))
  const isPlaying = usePlayer((s) => s.status === 'playing')
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'artist', descending: false })

  const sorted = useMemo(() => sortSongs(songs, sort.key, sort.descending), [songs, sort])
  const accessBySource = useMemo(() => new Map(sources.map((s) => [s.id, s.access])), [sources])

  const scrollRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual returns fresh functions each render
  const virtualizer = useVirtualizer({
    count: sorted.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  })

  const play = (index: number) => void playerStore.getState().playList(sorted.map((s) => s.id), index)
  const toggleSort = (key: SortKey) =>
    setSort((current) => ({ key, descending: current.key === key ? !current.descending : false }))

  if (sources.length === 0) {
    return (
      <section className="empty-view" aria-labelledby="songs-heading">
        <h1 id="songs-heading">Songs</h1>
        <p className="muted">Add a music folder to see your songs here.</p>
        <button type="button" className="primary" onClick={() => void sourcesStore.getState().addFolder()}>
          Add folder
        </button>
      </section>
    )
  }

  return (
    <section className="songs-view" aria-labelledby="songs-heading">
      <header className="view-header">
        <h1 id="songs-heading">Songs</h1>
        <span className="muted">
          {songs.length.toLocaleString()} {songs.length === 1 ? 'song' : 'songs'}
          {scanning && ' · scanning…'}
        </span>
      </header>

      {songs.length === 0 ? (
        <p className="muted">{scanning ? 'Scanning your music…' : 'No songs found in your music folders.'}</p>
      ) : (
        <>
          <div className="song-row song-header" role="presentation">
            <span />
            {COLUMNS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                className={`col-${key}`}
                aria-label={`Sort by ${label.toLowerCase()}`}
                aria-pressed={sort.key === key}
                onClick={() => toggleSort(key)}
              >
                {label}
                {sort.key === key && <span aria-hidden="true">{sort.descending ? ' ↓' : ' ↑'}</span>}
              </button>
            ))}
          </div>

          <div className="song-scroll" ref={scrollRef}>
            <ul aria-label="Songs" className="song-list" style={{ height: virtualizer.getTotalSize() }}>
              {virtualizer.getVirtualItems().map((item) => {
                const song = sorted[item.index]!
                const unavailable = accessBySource.get(song.sourceId) !== 'granted'
                const current = song.id === currentId
                return (
                  <li
                    key={song.id}
                    className={`song-row${current ? ' current' : ''}${unavailable ? ' unavailable' : ''}`}
                    aria-current={current ? 'true' : undefined}
                    style={{ transform: `translateY(${item.start}px)`, height: ROW_HEIGHT }}
                    onDoubleClick={() => play(item.index)}
                    title={unavailable ? 'Its folder needs access — play to restore it' : undefined}
                  >
                    <span className="song-play">
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Play ${song.title}`}
                        onClick={() => play(item.index)}
                      >
                        {unavailable ? <LockIcon size={16} /> : current && isPlaying ? <EqualizerIcon /> : <PlayIcon size={16} />}
                      </button>
                    </span>
                    <span className="col-title">
                      <Cover coverId={song.coverId} size={36} />
                      <span className="song-title">{song.title}</span>
                    </span>
                    <span className="col-artist">{song.artist}</span>
                    <span className="col-album">{song.album}</span>
                    <span className="col-addedAt muted">{new Date(song.addedAt).toLocaleDateString()}</span>
                    <span className="col-duration muted">{formatDuration(song.duration)}</span>
                    {unavailable && <span className="visually-hidden">(needs access)</span>}
                  </li>
                )
              })}
            </ul>
          </div>
        </>
      )}
    </section>
  )
}

function EqualizerIcon() {
  return (
    <span className="equalizer" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  )
}
