import { useRef, useState } from 'react'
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
import { importPlaylistFile } from './m3uFiles'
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

/**
 * "Import" button: picks an `.m3u` / `.m3u8` file and turns it into a new playlist.
 *
 * @requirement REQ-PL-005
 * @see docs/srs/05-playlists.md
 */
function ImportPlaylistButton() {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" onClick={() => input.current?.click()}>
        Import
      </button>
      <input
        ref={input}
        type="file"
        accept=".m3u,.m3u8"
        hidden
        aria-label="Playlist file to import"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = '' // so picking the same file again still fires
          if (file) void importPlaylistFile(file)
        }}
      />
    </>
  )
}

/** Scroll position, kept while the user visits a playlist and comes back. */
const scroll: { offset: number; filter?: string } = { offset: 0 }

/**
 * Grid of every playlist with its albums' covers, song count and length, filtered by name by the search bar.
 *
 * @requirement REQ-PL-001
 * @requirement REQ-UI-029
 * @requirement REQ-PL-005
 * @requirement REQ-LIB-007
 * @see docs/srs/05-playlists.md
 * @see docs/srs/07-ui.md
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
        <ViewHeading view="Playlists" id="playlists-heading" count={playlists.length} />
        <div className="view-actions">
          <ImportPlaylistButton />
          <NewPlaylistButton className="primary new-playlist" />
        </div>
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
