import type { CSSProperties, ReactNode } from 'react'
import { navigationStore } from '../../app/navigation'
import type { SongRecord } from '../../db/schema'
import type { SortKey } from '../library/sort'

/** Stands in for a playlist song that isn't in the library: it left it, or the library hasn't loaded yet. */
export interface PlaceholderSong {
  id: string
  placeholder: 'missing' | 'loading'
}

/** A song list's entry. */
export type ListSong = SongRecord | PlaceholderSong

export const isPlaceholder = (song: ListSong): song is PlaceholderSong => 'placeholder' in song

/** A column between the title and the duration of a song list. */
export interface TrackColumn {
  key: string
  label: string
  /** Grid track size, e.g. `minmax(0, 1.4fr)`. */
  width: string
  /** Hidden on narrow windows. */
  wide?: boolean
  /** Its header sorts the list by this key. */
  sortKey?: SortKey
  render: (song: SongRecord) => ReactNode
}

/** The album name, which opens the album page (REQ-LIB-005). */
export const albumColumn: TrackColumn = {
  key: 'album',
  label: 'Album',
  width: 'minmax(0, 1.4fr)',
  wide: true,
  sortKey: 'album',
  render: (s) => (
    <button
      type="button"
      className="song-link muted"
      onClick={() => navigationStore.getState().open({ view: 'Albums', albumKey: s.albumKey })}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {s.album}
    </button>
  ),
}

export const columnClass = (column: TrackColumn) => `col-${column.key}${column.wide ? ' col-wide' : ''}`

/**
 * Grid columns of a song list: leading cells (play button, drag handle...), title, the given columns, duration
 * and row actions. Wide-only columns drop out on narrow windows.
 */
export function songTableStyle(leading: readonly string[], columns: readonly TrackColumn[]): CSSProperties {
  const template = (narrow: boolean) =>
    [...leading, 'minmax(0, 2.2fr)', ...columns.filter((c) => !(narrow && c.wide)).map((c) => c.width), '3.5rem', '4.75rem'].join(' ')
  return { '--song-cols': template(false), '--song-cols-narrow': template(true) } as CSSProperties
}
