import type { ReactNode } from 'react'
import type { View } from '../../app/navigation'
import { ViewHeading } from '../../app/ViewHeading'
import type { SongRecord } from '../../db/schema'
import { albumColumn } from './songColumns'
import { SongList } from './SongList'

const COLUMNS = [albumColumn]

/**
 * A full-height song list with a heading and the song count, used by the Songs and Favorites views: the shared
 * song list, sorted by title to start with, rendering only the rows in view.
 *
 * @requirement REQ-LIB-004
 * @requirement REQ-FAV-002
 * @requirement REQ-UI-003
 * @see docs/srs/02-library.md
 * @see docs/srs/04-favorites.md
 * @see docs/srs/07-ui.md
 */
export function SongTable({
  songs,
  view,
  headingId,
  listLabel,
  status,
  empty,
  filter,
  children,
}: {
  songs: readonly SongRecord[]
  view: View
  headingId: string
  /** Accessible name of the list. */
  listLabel: string
  /** Extra text after the song count, e.g. " · scanning…". */
  status?: string
  /** Shown instead of the list when there are no songs. */
  empty: ReactNode
  /** The search the songs are filtered by (REQ-LIB-007); a new one starts the list at the top. */
  filter?: string
  /** Shown between the heading and the list, e.g. notices. */
  children?: ReactNode
}) {
  return (
    <section className="songs-view" aria-labelledby={headingId}>
      <header className="view-header">
        <ViewHeading view={view} id={headingId} />
      </header>
      <SongList
        songs={songs}
        label={listLabel}
        columns={COLUMNS}
        defaultSort={{ key: 'title', descending: false }}
        virtual
        filter={filter}
        empty={empty}
        summary={
          <span className="muted">
            {songs.length.toLocaleString()} {songs.length === 1 ? 'song' : 'songs'}
            {status}
          </span>
        }
      >
        {children}
      </SongList>
    </section>
  )
}
