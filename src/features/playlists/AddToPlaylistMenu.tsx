import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { NameDialog } from '../../ui/Dialog'
import { PlusIcon } from '../../ui/icons'
import { showToast } from '../../ui/toastStore'
import { addedMessage, playlistsStore, usePlaylists } from './store'

/**
 * "Add to playlist" button and menu: every playlist, plus "New playlist…". Works for one song (a row),
 * an album, or a selection; says when songs were already in the playlist.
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
  /** Accessible name of the button, e.g. "Add Sunrise to playlist". */
  label: string
  /** Title of the song when `songIds` holds exactly one, for messages. */
  songTitle?: string
  variant?: 'icon' | 'button'
}) {
  const playlists = usePlaylists((s) => s.playlists)
  const [open, setOpen] = useState(false)
  const [naming, setNaming] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  /** Null until measured; the menu stays hidden until then. */
  const [position, setPosition] = useState<CSSProperties | null>(null)
  /** Where the button was when the menu was placed. */
  const anchor = useRef({ top: 0, left: 0 })

  // Fixed position next to the button, in a portal, so scrolling lists and row overflow don't clip it.
  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return setPosition(null)
    const rect = buttonRef.current.getBoundingClientRect()
    anchor.current = { top: rect.top, left: rect.left }
    const below = rect.bottom < window.innerHeight * 0.6
    setPosition({
      right: Math.max(8, window.innerWidth - rect.right),
      ...(below ? { top: rect.bottom + 4 } : { bottom: window.innerHeight - rect.top + 4 }),
    })
  }, [open])

  // Focus once placed; preventScroll, or focusing could scroll the page — which closes the menu.
  useEffect(() => {
    if (position) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
  }, [position])

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      const target = e.target as Node
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return
      setOpen(false)
    }
    // Only scrolling that moved the button leaves the menu in the wrong place. Scroll events arrive a frame
    // late, so the one from scrolling the button into view can come after the menu opened: compare positions.
    const closeOnScroll = () => {
      const rect = buttonRef.current?.getBoundingClientRect()
      if (!rect || Math.abs(rect.top - anchor.current.top) > 1 || Math.abs(rect.left - anchor.current.left) > 1) setOpen(false)
    }
    const closeOnResize = () => setOpen(false)
    document.addEventListener('pointerdown', close)
    window.addEventListener('scroll', closeOnScroll, true)
    window.addEventListener('resize', closeOnResize)
    return () => {
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('scroll', closeOnScroll, true)
      window.removeEventListener('resize', closeOnResize)
    }
  }, [open])

  const addTo = async (playlistId: string, name: string) => {
    setOpen(false)
    const result = await playlistsStore.getState().addSongs(playlistId, songIds)
    showToast(addedMessage(name, result, songIds.length === 1 ? songTitle : undefined))
  }

  const onMenuKey = (e: React.KeyboardEvent) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    const index = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape') {
      setOpen(false)
      buttonRef.current?.focus()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      items[(index + step + items.length) % items.length]?.focus()
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={variant === 'icon' ? 'icon-button add-to-playlist' : 'add-to-playlist-button'}
        aria-label={variant === 'icon' ? label : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        title={variant === 'icon' ? 'Add to playlist' : undefined}
        disabled={songIds.length === 0}
        onClick={() => setOpen(!open)}
      >
        {variant === 'icon' ? <PlusIcon size={18} /> : label}
      </button>

      {open &&
        createPortal(
          <div ref={menuRef} className="menu" role="menu" aria-label="Add to playlist" style={position ?? { visibility: 'hidden' }} onKeyDown={onMenuKey}>
            <button
              type="button"
              role="menuitem"
              className="menu-new"
              onClick={() => {
                setOpen(false)
                setNaming(true)
              }}
            >
              <PlusIcon size={16} /> New playlist…
            </button>
            {playlists.length > 0 && <div className="menu-separator" role="separator" />}
            {playlists.map((p) => (
              <button key={p.id} type="button" role="menuitem" onClick={() => void addTo(p.id, p.name)}>
                {p.name}
              </button>
            ))}
          </div>,
          document.body,
        )}

      {naming && (
        <NameDialog
          title="New playlist"
          submitLabel="Create"
          onClose={() => setNaming(false)}
          onSubmit={async (name) => {
            const created = await playlistsStore.getState().create(name)
            if (!created.ok) return created.error
            await addTo(created.id, name.trim())
            return null
          }}
        />
      )}
    </>
  )
}
