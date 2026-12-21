import { useState } from 'react'
import { NAVIGATION_SHORTCUTS } from '../../../app/navigation'
import { Dialog } from '../../../ui/Dialog'
import { keyCapOf, PLAYER_SHORTCUTS, type PlayerShortcut } from '../../player/keyboard'

/**
 * Settings → Keyboard: "Keyboard shortcuts", which opens the list of every key the app handles, grouped, each key
 * drawn as a key cap. The list is `PLAYER_SHORTCUTS`, the table the key handler uses. Not on phones (the group is
 * left out there).
 *
 * @requirement REQ-UI-017
 * @requirement REQ-UI-021
 * @see docs/srs/07-ui.md
 */
export function KeyboardShortcutsOption() {
  const [open, setOpen] = useState(false)
  return (
    <div className="option option-switch">
      <div className="option-text">
        <div className="option-label">Keyboard shortcuts</div>
        <p className="option-description muted">The keys that control playback and volume.</p>
      </div>
      <button type="button" onClick={() => setOpen(true)}>
        Show
      </button>
      {open && <KeyboardShortcutsDialog onClose={() => setOpen(false)} />}
    </div>
  )
}

export function KeyboardShortcutsDialog({ onClose }: { onClose: () => void }) {
  const groups = new Map<string, PlayerShortcut[]>()
  for (const s of PLAYER_SHORTCUTS) groups.set(s.group, [...(groups.get(s.group) ?? []), s])
  return (
    <Dialog title="Keyboard shortcuts" className="shortcuts-dialog" dismissible onClose={onClose}>
      {[...groups].map(([group, shortcuts]) => (
        <section key={group} aria-label={group}>
          <h3>{group}</h3>
          <dl className="shortcuts">
            {shortcuts.map((s) => (
              <div key={s.label}>
                <dt>{s.label}</dt>
                <dd>
                  {s.keys.map((key) => (
                    <kbd key={key}>{keyCapOf(key)}</kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <section aria-label="Navigation">
        <h3>Navigation</h3>
        <dl className="shortcuts">
          {NAVIGATION_SHORTCUTS.map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>
                {s.keys.map((key) => (
                  <kbd key={key}>{keyCapOf(key)}</kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </Dialog>
  )
}
