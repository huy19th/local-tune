import { useRef, useState } from 'react'
import type { SongRecord } from '../../db/schema'
import { AddToQueueIcon, EditIcon, MoreIcon, PlayNextIcon, PlusIcon } from '../../ui/icons'
import { PopupMenu } from '../../ui/Menu'
import { showToast } from '../../ui/toastStore'
import { playerStore } from '../player/player'
import { NewPlaylistDialog, PlaylistMenuItems } from '../playlists/AddToPlaylistMenu'
import { openTagEditor } from '../tags/editor'

/**
 * A song row's "More options" button (three dots) and menu: Play next, Add to queue, Add to playlist (which
 * turns the menu into the playlist menu) and Edit tags.
 *
 * @requirement REQ-LIB-004
 * @requirement REQ-PLAY-005
 * @requirement REQ-PLAY-006
 * @requirement REQ-PL-002
 * @requirement REQ-TAG-001
 * @see docs/srs/02-library.md
 * @see docs/srs/03-playback.md
 */
export function SongMenu({ song }: { song: SongRecord }) {
  const [menu, setMenu] = useState<'closed' | 'options' | 'playlists'>('closed')
  const [naming, setNaming] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const close = () => setMenu('closed')

  const playNext = () => {
    close()
    playerStore.getState().playNext([song.id])
    showToast(`“${song.title}” will play next.`)
  }
  const addToQueue = () => {
    close()
    playerStore.getState().addToQueue([song.id])
    showToast(`Added “${song.title}” to the queue.`)
  }
  const editTags = () => {
    close()
    void openTagEditor(song)
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="icon-button song-menu-button"
        aria-label={`More options for ${song.title}`}
        aria-haspopup="menu"
        aria-expanded={menu !== 'closed'}
        title="More options"
        onClick={() => setMenu(menu === 'closed' ? 'options' : 'closed')}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <MoreIcon size={18} />
      </button>

      {/* Keyed so the menu is placed and focused again when it switches to the playlists. */}
      {menu === 'options' && (
        <PopupMenu key="options" anchor={buttonRef} label={`Options for ${song.title}`} onClose={close}>
          <button type="button" role="menuitem" onClick={playNext}>
            <PlayNextIcon size={16} /> Play next
          </button>
          <button type="button" role="menuitem" onClick={addToQueue}>
            <AddToQueueIcon size={16} /> Add to queue
          </button>
          <button type="button" role="menuitem" aria-haspopup="menu" onClick={() => setMenu('playlists')}>
            <PlusIcon size={16} /> Add to playlist
          </button>
          <button type="button" role="menuitem" onClick={editTags}>
            <EditIcon size={16} /> Edit tags
          </button>
        </PopupMenu>
      )}
      {menu === 'playlists' && (
        <PopupMenu key="playlists" anchor={buttonRef} label="Add to playlist" onClose={close}>
          <PlaylistMenuItems
            songIds={[song.id]}
            songTitle={song.title}
            onClose={close}
            onNew={() => {
              close()
              setNaming(true)
            }}
          />
        </PopupMenu>
      )}

      {naming && <NewPlaylistDialog songIds={[song.id]} songTitle={song.title} onClose={() => setNaming(false)} />}
    </>
  )
}
