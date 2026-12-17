import { useState, type ReactNode, type RefObject } from 'react'
import { PlusIcon } from '../../ui/icons'
import { PopupMenu } from '../../ui/Menu'
import type { MenuPoint } from '../../ui/contextMenu'
import { NewPlaylistDialog, PlaylistMenuItems } from '../playlists/AddToPlaylistMenu'

/** One item of an `ActionMenu`, or the "Add to playlist" item that turns the menu into the playlist menu. */
export type MenuAction = { label: string; icon: ReactNode; onSelect: () => void; disabled?: boolean } | 'add-to-playlist'

/**
 * A menu of actions on some songs, next to a button (`anchor`) or at the pointer (`at`, REQ-LIB-009). Its
 * "Add to playlist" item turns it into the playlist menu, whose "New playlist…" names a playlist in a dialog.
 * Mounted while open; `onClose` once it is done (an action chosen, closed, or the dialog closed).
 *
 * @requirement REQ-LIB-004
 * @requirement REQ-LIB-009
 * @requirement REQ-PL-002
 * @see docs/srs/02-library.md
 */
export function ActionMenu({
  anchor,
  at,
  label,
  actions,
  songIds,
  songTitle,
  onClose,
}: {
  anchor: RefObject<HTMLElement | null>
  at?: MenuPoint
  /** Accessible name of the menu. */
  label: string
  actions: readonly MenuAction[]
  /** The songs "Add to playlist" adds. */
  songIds: readonly string[]
  /** Title of the song when `songIds` holds exactly one, for messages. */
  songTitle?: string
  onClose: () => void
}) {
  const [stage, setStage] = useState<'options' | 'playlists' | 'naming'>('options')
  if (stage === 'naming') return <NewPlaylistDialog songIds={songIds} songTitle={songTitle} onClose={onClose} />
  if (stage === 'playlists')
    return (
      // Keyed so the menu is placed again when it switches to the playlists.
      <PopupMenu key="playlists" anchor={anchor} at={at} label="Add to playlist" onClose={onClose}>
        <PlaylistMenuItems songIds={songIds} songTitle={songTitle} onClose={onClose} onNew={() => setStage('naming')} />
      </PopupMenu>
    )
  return (
    <PopupMenu key="options" anchor={anchor} at={at} label={label} onClose={onClose}>
      {actions.map((action) =>
        action === 'add-to-playlist' ? (
          <button key={action} type="button" role="menuitem" aria-haspopup="menu" onClick={() => setStage('playlists')}>
            <PlusIcon size={16} /> Add to playlist
          </button>
        ) : (
          <button
            key={action.label}
            type="button"
            role="menuitem"
            disabled={action.disabled}
            onClick={() => {
              onClose()
              action.onSelect()
            }}
          >
            {action.icon} {action.label}
          </button>
        ),
      )}
    </PopupMenu>
  )
}
