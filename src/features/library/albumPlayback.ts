import { playerStore, usePlayer } from '../player/player'
import type { Album } from './grouping'

/** The player's `origin` for a queue started from the album (REQ-PLAY-017). */
export const albumOrigin = (albumKey: string) => `album:${albumKey}`

/** Plays `songIds` from `index` as the new queue, started from the album (REQ-PLAY-017). */
export function playFromAlbum(albumKey: string, songIds: readonly string[], index = 0) {
  void playerStore.getState().playList([...songIds], index, albumOrigin(albumKey))
}

/**
 * The album's Play / Pause button: the album is current when the queue was started from it and its song is the
 * current one; it is playing when it is current and the player plays (or loads). While it is current the button
 * pauses and resumes; otherwise it starts the album from its first song.
 *
 * @requirement REQ-PLAY-017
 * @requirement REQ-LIB-012
 * @see docs/srs/03-playback.md
 * @see docs/srs/02-library.md
 */
export function useAlbumPlayback(album: Album | undefined): { playing: boolean; playOrPause: () => void } {
  const current = usePlayer((s) => {
    if (!album || s.origin !== albumOrigin(album.key) || s.status === 'idle') return false
    const songId = s.index >= 0 ? s.queue[s.index] : undefined
    return songId !== undefined && album.songs.some((song) => song.id === songId)
  })
  const status = usePlayer((s) => s.status)
  return {
    playing: current && (status === 'playing' || status === 'loading'),
    playOrPause: () => {
      if (!album) return
      if (current) playerStore.getState().togglePlay()
      else playFromAlbum(album.key, album.songs.map((s) => s.id))
    },
  }
}
