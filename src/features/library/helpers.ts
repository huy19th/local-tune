import { useMemo } from 'react'
import type { SongRecord } from '../../db/schema'
import { playerStore } from '../player/player'
import { useSources } from '../sources/store'

/** True when the song's folder doesn't have access right now (REQ-SRC-003). */
export function useIsUnavailable(): (song: SongRecord) => boolean {
  const sources = useSources((s) => s.sources)
  const accessBySource = useMemo(() => new Map(sources.map((s) => [s.id, s.access])), [sources])
  return (song) => accessBySource.get(song.sourceId) !== 'granted'
}

/** Plays `songs` from `index` on, as the new queue (REQ-PLAY-002). */
export function playSongs(songs: readonly SongRecord[], index = 0) {
  void playerStore.getState().playList(songs.map((s) => s.id), index)
}

/** "2 albums · 14 songs" */
export function countsOf(albums: number, songs: number): string {
  return `${albums} ${albums === 1 ? 'album' : 'albums'} · ${songs.toLocaleString()} ${songs === 1 ? 'song' : 'songs'}`
}
