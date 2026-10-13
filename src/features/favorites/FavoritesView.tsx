import { useMemo } from 'react'
import type { SongRecord } from '../../db/schema'
import { HeartIcon } from '../../ui/icons'
import { fileNameOf } from '../library/helpers'
import { SongTable } from '../library/SongTable'
import { useLibrary } from '../library/store'
import { favoritesStore, useFavorites } from './store'

/**
 * All favorite songs, in the same list as the Songs view (same columns, sorting, selection and row actions).
 * Playing one plays the favorites from that song on. Favorites whose song left the library (source removed,
 * file deleted) are named in a notice instead of disappearing.
 *
 * @requirement REQ-FAV-002
 * @see docs/srs/04-favorites.md
 */
export function FavoritesView() {
  const addedAt = useFavorites((s) => s.addedAt)
  const songById = useLibrary((s) => s.songById)
  const songsLoaded = useLibrary((s) => s.songsLoaded)

  const { songs, missing } = useMemo(() => {
    const songs: SongRecord[] = []
    const missing: string[] = []
    for (const songId of addedAt.keys()) {
      const song = songById.get(songId)
      if (song) songs.push(song)
      // Before the index loads, a song missing from it may still exist: don't call it missing yet.
      else if (songsLoaded) missing.push(songId)
    }
    return { songs, missing }
  }, [addedAt, songById, songsLoaded])

  return (
    <SongTable
      songs={songs}
      title="Favorites"
      headingId="favorites-heading"
      listLabel="Favorite songs"
      empty={
        <p className="muted">
          No favorites yet. Click the heart <HeartIcon size={16} /> next to any song — or in the player — to add it here.
        </p>
      }
    >
      {missing.length > 0 && <MissingNotice songIds={missing} />}
    </SongTable>
  )
}

function MissingNotice({ songIds }: { songIds: string[] }) {
  const names = songIds.map(fileNameOf)
  return (
    <div className="notice" role="region" aria-label="Unavailable favorites">
      <span>
        {songIds.length === 1 ? '1 favorite is' : `${songIds.length} favorites are`} no longer in your library — the
        folder was removed, or the file was deleted or moved: {names.join(', ')}.
      </span>
      <button
        type="button"
        className="notice-action"
        onClick={() => songIds.forEach((id) => void favoritesStore.getState().remove(id))}
      >
        Remove from favorites
      </button>
    </div>
  )
}
