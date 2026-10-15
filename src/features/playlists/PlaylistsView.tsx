import { useState } from 'react'
import { navigationStore } from '../../app/navigation'
import { ViewHeading } from '../../app/ViewHeading'
import { Card, CardGrid } from '../../ui/CardGrid'
import { CoverMosaic } from '../../ui/Cover'
import { NameDialog } from '../../ui/Dialog'
import { PlusIcon } from '../../ui/icons'
import { useAlbumByKey, useLibrary } from '../library/store'
import { playlistFields } from '../search/match'
import { NoResults } from '../search/NoResults'
import { useSearch, useSearchResults } from '../search/store'
import { playlistCoverIds, playlistsStore, playlistSummary, usePlaylists } from './store'

/** "New playlist" button and its name dialog; opens the new playlist once created. */
export function NewPlaylistButton({ className }: { className?: string }) {
  const [naming, setNaming] = useState(false)
  return (
    <>
      <button type="button" className={className} onClick={() => setNaming(true)}>
        <PlusIcon size={16} /> New playlist
      </button>
      {naming && (
        <NameDialog
          title="New playlist"
          submitLabel="Create"
          onClose={() => setNaming(false)}
          onSubmit={async (name) => {
            const created = await playlistsStore.getState().create(name)
            if (!created.ok) return created.error
            navigationStore.getState().show({ view: 'Playlists', playlistId: created.id })
            return null
          }}
        />
      )}
    </>
  )
}

/** Scroll position, kept while the user visits a playlist and comes back. */
const scroll: { offset: number; filter?: string } = { offset: 0 }

/**
 * Grid of every playlist with its albums' covers, song count and length, filtered by name by the search bar.
 *
 * @requirement REQ-PL-001
 * @requirement REQ-LIB-007
 * @see docs/srs/05-playlists.md
 */
export function PlaylistsView() {
  const allPlaylists = usePlaylists((s) => s.playlists)
  const playlists = useSearchResults(allPlaylists, playlistFields)
  const query = useSearch((s) => s.query)
  const songById = useLibrary((s) => s.songById)
  const albumByKey = useAlbumByKey()

  return (
    <section className="library-view" aria-labelledby="playlists-heading">
      <header className="view-header">
        <ViewHeading view="Playlists" id="playlists-heading" />
        <NewPlaylistButton className="primary new-playlist" />
      </header>

      {allPlaylists.length === 0 ? (
        <p className="muted empty-view">
          No playlists yet. Create one here, or use “Add to playlist” on any song, album or selection of songs.
        </p>
      ) : playlists.length === 0 ? (
        <NoResults query={query} />
      ) : (
        <CardGrid
          items={playlists}
          label="Playlists"
          getKey={(p) => p.id}
          renderCard={(p, coverSize) => (
            <Card
              cover={<CoverMosaic coverIds={playlistCoverIds(p, songById, albumByKey)} size={coverSize} />}
              title={p.name}
              subtitle={playlistSummary(p, songById)}
              onClick={() => navigationStore.getState().open({ view: 'Playlists', playlistId: p.id })}
            />
          )}
          scroll={scroll}
          filter={query}
        />
      )}
    </section>
  )
}
