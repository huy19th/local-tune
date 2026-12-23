import { useIsPhone } from '../../app/phone'
import { ViewHeading } from '../../app/ViewHeading'
import { SETTINGS_GROUPS, type SettingsGroup } from './groups'

/**
 * The Settings page: per-device preferences, grouped under headings, each group's options in a card. Each option
 * saves itself on change; there is no Save button and no search bar.
 *
 * @requirement REQ-UI-004
 * @requirement REQ-UI-028
 * @see docs/srs/07-ui.md
 */
export function SettingsView({ groups = SETTINGS_GROUPS }: { groups?: SettingsGroup[] }) {
  const isPhone = useIsPhone()
  const shown = groups.filter((group) => !(isPhone && group.hideOnPhone))
  return (
    <section className="settings-view" aria-labelledby="settings-heading">
      <header className="view-header">
        <ViewHeading view="Settings" id="settings-heading" />
      </header>
      {shown.map((group) => (
        <section key={group.id} className="settings-group" aria-labelledby={`settings-${group.id}`}>
          <h2 id={`settings-${group.id}`}>{group.title}</h2>
          {group.options.length === 0 ? (
            <p className="muted">No options here yet.</p>
          ) : (
            <div className="settings-card">
              {group.options.map((Option, i) => (
                <Option key={i} />
              ))}
            </div>
          )}
        </section>
      ))}
    </section>
  )
}
