import { useRef, useState } from 'react'
import type { SongRecord } from '../../db/schema'
import { MoreIcon } from '../../ui/icons'
import { ActionMenu } from './ActionMenu'
import { songActions } from './songActions'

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
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="icon-button song-menu-button"
        aria-label={`More options for ${song.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="More options"
        onClick={() => setOpen(!open)}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <MoreIcon size={18} />
      </button>
      {open && (
        <ActionMenu
          anchor={buttonRef}
          label={`Options for ${song.title}`}
          actions={songActions([song])}
          songIds={[song.id]}
          songTitle={song.title}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
