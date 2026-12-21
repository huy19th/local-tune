import { useRef, useState } from 'react'
import { NameDialog } from '../../ui/Dialog'
import { PlusIcon } from '../../ui/icons'
import { PopupMenu } from '../../ui/Menu'
import { showToast } from '../../ui/toastStore'
import { addedMessage, playlistsStore, usePlaylists } from './store'

/**
 * "Add to playlist" button and menu: every playlist, plus "New playlist…". Works for one song, an album, or a
 * selection; says when songs were already in the playlist.
 *
 * @requirement REQ-PL-002
 * @see docs/srs/05-playlists.md
 */
export function AddToPlaylistMenu({
  songIds,
  label,
  songTitle,
  variant = 'icon',
}: {
  songIds: readonly string[]
  /** Accessible name of the button, e.g. "Add album to playlist". */
  label: string
  /** Title of the song when `songIds` holds exactly one, for messages. */
  songTitle?: string
  variant?: 'icon' | 'button'
}) {
  const [open, setOpen] = useState(false)
  const [naming, setNaming] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={variant === 'icon' ? 'icon-button add-to-playlist' : 'text-button add-to-playlist-button'}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={variant === 'icon' ? 'Add to playlist' : label}
        disabled={songIds.length === 0}
        onClick={() => setOpen(!open)}
      >
        {variant === 'icon' ? (
          <PlusIcon size={18} />
        ) : (
          <>
            {/* REQ-LIB-010: icon before the label. */}
            <PlusIcon size={16} />
            <span className="button-label">{label}</span>
          </>
        )}
      </button>

      {open && (
        <PopupMenu anchor={buttonRef} label="Add to playlist" onClose={() => setOpen(false)}>
          <PlaylistMenuItems
            songIds={songIds}
            songTitle={songTitle}
            onClose={() => setOpen(false)}
            onNew={() => {
              setOpen(false)
              setNaming(true)
            }}
          />
        </PopupMenu>
      )}

      {naming && <NewPlaylistDialog songIds={songIds} songTitle={songTitle} onClose={() => setNaming(false)} />}
    </>
  )
}

async function addToPlaylist(playlistId: string, name: string, songIds: readonly string[], songTitle?: string) {
  const result = await playlistsStore.getState().addSongs(playlistId, songIds)
  showToast(addedMessage(name, result, songIds.length === 1 ? songTitle : undefined))
}

/**
 * The items of an "Add to playlist" menu: "New playlist…" (calls `onNew`), then every playlist.
 *
 * @requirement REQ-PL-002
 * @see docs/srs/05-playlists.md
 */
export function PlaylistMenuItems({
  songIds,
  songTitle,
  onClose,
  onNew,
}: {
  songIds: readonly string[]
  songTitle?: string
  onClose: () => void
  onNew: () => void
}) {
  const playlists = usePlaylists((s) => s.playlists)
  return (
    <>
      <button type="button" role="menuitem" className="menu-new" onClick={onNew}>
        <PlusIcon size={16} /> New playlist…
      </button>
      {playlists.length > 0 && <div className="menu-separator" role="separator" />}
      {playlists.map((p) => (
        <button
          key={p.id}
          type="button"
          role="menuitem"
          onClick={() => {
            onClose()
            void addToPlaylist(p.id, p.name, songIds, songTitle)
          }}
        >
          {p.name}
        </button>
      ))}
    </>
  )
}

/**
 * Names a new playlist and adds the songs to it.
 *
 * @requirement REQ-PL-002
 * @see docs/srs/05-playlists.md
 */
export function NewPlaylistDialog({
  songIds,
  songTitle,
  onClose,
}: {
  songIds: readonly string[]
  songTitle?: string
  onClose: () => void
}) {
  return (
    <NameDialog
      title="New playlist"
      submitLabel="Create"
      onClose={onClose}
      onSubmit={async (name) => {
        const created = await playlistsStore.getState().create(name)
        if (!created.ok) return created.error
        await addToPlaylist(created.id, name.trim(), songIds, songTitle)
        return null
      }}
    />
  )
}
