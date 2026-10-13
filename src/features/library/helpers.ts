import { useMemo } from 'react'
import type { SongRecord } from '../../db/schema'
import { playerStore } from '../player/player'
import { queueSkippingUnavailable } from '../player/queue'
import { useSources } from '../sources/store'
import { useLibrary } from './store'

/** True when the song's folder doesn't have access right now (REQ-SRC-003). */
export function useIsUnavailable(): (song: SongRecord) => boolean {
  const sources = useSources((s) => s.sources)
  const accessBySource = useMemo(() => new Map(sources.map((s) => [s.id, s.access])), [sources])
  return (song) => accessBySource.get(song.sourceId) !== 'granted'
}

/**
 * For lists of song IDs that may outlive their songs (favorites, playlists): true when the song can't be
 * played right now — not in the library any more (source removed, file deleted), or its folder lacks access.
 */
export function useIsIdUnavailable(): (songId: string) => boolean {
  const songById = useLibrary((s) => s.songById)
  const isUnavailable = useIsUnavailable()
  return (songId) => {
    const song = songById.get(songId)
    return !song || isUnavailable(song)
  }
}

/** Plays `songs` from `index` on, as the new queue (REQ-PLAY-002). */
export function playSongs(songs: readonly SongRecord[], index = 0) {
  void playerStore.getState().playList(songs.map((s) => s.id), index)
}

/** Plays a list, leaving unavailable songs out of the queue (REQ-PL-003, REQ-FAV-002). */
export function playSkippingUnavailable(songIds: readonly string[], isUnavailable: (songId: string) => boolean, index?: number) {
  const queue = queueSkippingUnavailable(songIds, isUnavailable, index)
  void playerStore.getState().playList(queue.songIds, queue.start)
}

/** A song ID's file name without extension — all that's known of a song that left the library. */
export function fileNameOf(songId: string): string {
  const relPath = songId.slice(songId.indexOf(':') + 1)
  const name = relPath.slice(relPath.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

/** "2 albums · 14 songs" */
export function countsOf(albums: number, songs: number): string {
  return `${albums} ${albums === 1 ? 'album' : 'albums'} · ${songs.toLocaleString()} ${songs === 1 ? 'song' : 'songs'}`
}
