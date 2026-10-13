import { useState } from 'react'
import { navigationStore } from '../../app/navigation'
import { NameDialog } from '../../ui/Dialog'
import { PlusIcon } from '../../ui/icons'
import { useLibrary } from '../library/store'
import { playlistsStore, playlistSummary, usePlaylists } from './store'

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
 * Every playlist with its song count and length.
 *
 * @requirement REQ-PL-001
 * @see docs/srs/05-playlists.md
 */
export function PlaylistsView() {
  const playlists = usePlaylists((s) => s.playlists)
  const songById = useLibrary((s) => s.songById)

  return (
    <section className="detail-page" aria-labelledby="playlists-heading">
      <header className="view-header">
        <h1 id="playlists-heading">Playlists</h1>
        <NewPlaylistButton className="primary new-playlist" />
      </header>

      {playlists.length === 0 ? (
        <p className="muted empty-view">
          No playlists yet. Create one here, or use “Add to playlist” on any song, album or selection of songs.
        </p>
      ) : (
        <ul className="playlist-list" aria-label="Playlists">
          {playlists.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="playlist-row"
                onClick={() => navigationStore.getState().open({ view: 'Playlists', playlistId: p.id })}
              >
                <span className="playlist-name">{p.name}</span>
                <span className="muted">{playlistSummary(p, songById)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
