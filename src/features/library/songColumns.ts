import type { CSSProperties, ReactNode } from 'react'
import type { SongRecord } from '../../db/schema'

/** A column between the title and the duration of a song table. */
export interface TrackColumn {
  key: string
  label: string
  /** Grid track size, e.g. `minmax(0, 1.4fr)`. */
  width: string
  /** Hidden on narrow windows. */
  wide?: boolean
  render: (song: SongRecord) => ReactNode
}

export const artistColumn: TrackColumn = { key: 'artist', label: 'Artist', width: 'minmax(0, 1.4fr)', render: (s) => s.artist }
export const albumColumn: TrackColumn = { key: 'album', label: 'Album', width: 'minmax(0, 1.4fr)', wide: true, render: (s) => s.album }

export const columnClass = (column: TrackColumn) => `col-${column.key}${column.wide ? ' col-wide' : ''}`

/**
 * Grid columns of a song table, laid out like the Songs view: leading cells (play button, drag handle...),
 * title, the given columns, duration and row actions. Wide-only columns drop out on narrow windows.
 */
export function songTableStyle(leading: readonly string[], columns: readonly TrackColumn[]): CSSProperties {
  const template = (narrow: boolean) =>
    [...leading, 'minmax(0, 2.2fr)', ...columns.filter((c) => !(narrow && c.wide)).map((c) => c.width), '56px', '108px'].join(' ')
  return { '--song-cols': template(false), '--song-cols-narrow': template(true) } as CSSProperties
}
