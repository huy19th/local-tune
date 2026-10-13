import { useMemo, useState } from 'react'
import type { SongRecord } from '../../db/schema'
import { CloseIcon, HeartIcon, PlayIcon } from '../../ui/icons'
import { fileNameOf, playSkippingUnavailable, useIsIdUnavailable } from '../library/helpers'
import { sortSongs } from '../library/sort'
import { useLibrary } from '../library/store'
import { TrackList } from '../library/TrackList'
import { favoritesStore, useFavorites } from './store'

const SORTS = {
  recent: 'Recently favorited',
  title: 'Title',
  artist: 'Artist',
  album: 'Album',
} as const
type FavoritesSort = keyof typeof SORTS

/**
 * All favorite songs, most recently favorited first. Favorites whose song left the library (source removed,
 * file deleted) are listed separately instead of disappearing.
 *
 * @requirement REQ-FAV-002
 * @see docs/srs/04-favorites.md
 */
export function FavoritesView() {
  const addedAt = useFavorites((s) => s.addedAt)
  const songById = useLibrary((s) => s.songById)
  const songsLoaded = useLibrary((s) => s.songsLoaded)
  const isUnavailable = useIsIdUnavailable()
  const [sort, setSort] = useState<FavoritesSort>('recent')

  const { songs, missing } = useMemo(() => {
    const songs: SongRecord[] = []
    const missing: string[] = []
    const newestFirst = [...addedAt].sort((a, b) => b[1] - a[1])
    for (const [songId] of newestFirst) {
      const song = songById.get(songId)
      if (song) songs.push(song)
      else if (songsLoaded) missing.push(songId)
    }
    return { songs: sort === 'recent' ? songs : sortSongs(songs, sort, false), missing }
  }, [addedAt, songById, songsLoaded, sort])

  const ids = songs.map((s) => s.id)
  const play = (index?: number) => playSkippingUnavailable(ids, isUnavailable, index)

  return (
    <section className="detail-page favorites-view" aria-labelledby="favorites-heading">
      <header className="view-header">
        <h1 id="favorites-heading">Favorites</h1>
        {addedAt.size > 0 && (
          <span className="muted">
            {addedAt.size.toLocaleString()} {addedAt.size === 1 ? 'song' : 'songs'}
          </span>
        )}
      </header>

      {addedAt.size === 0 ? (
        <div className="empty-view">
          <p className="muted">
            No favorites yet. Click the heart <HeartIcon size={16} /> next to any song — or in the player — to add it
            here.
          </p>
        </div>
      ) : (
        <>
          <div className="list-toolbar">
            <button type="button" className="primary play-all" disabled={songs.length === 0} onClick={() => play()}>
              <PlayIcon size={18} /> Play all
            </button>
            <label className="sort-select">
              Sort by{' '}
              <select value={sort} onChange={(e) => setSort(e.currentTarget.value as FavoritesSort)}>
                {Object.entries(SORTS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <TrackList songs={songs} label="Favorite songs" detail={(song) => song.artist} showCover onPlay={play} />

          {missing.length > 0 && (
            <>
              <h2 id="favorites-missing">Unavailable</h2>
              <p className="muted">
                These songs are no longer in your library — their folder was removed, or the file was deleted or moved.
              </p>
              <ul className="track-list" aria-labelledby="favorites-missing">
                {missing.map((songId) => (
                  <MissingRow key={songId} songId={songId} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  )
}

function MissingRow({ songId }: { songId: string }) {
  const name = fileNameOf(songId)
  return (
    <li className="track-row unavailable missing-row">
      <span />
      <span className="col-title">
        <span className="song-title">{name}</span>
      </span>
      <span className="track-detail muted">Not in your library</span>
      <span />
      <span className="song-actions">
        <button
          type="button"
          className="icon-button"
          aria-label={`Remove ${name} from favorites`}
          title="Remove from favorites"
          onClick={() => void favoritesStore.getState().remove(songId)}
        >
          <CloseIcon size={18} />
        </button>
      </span>
    </li>
  )
}
