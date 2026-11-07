import { useRef, useState } from 'react'
import { MoreIcon } from '../ui/icons'
import { PopupMenu } from '../ui/Menu'
import { navigationStore, useNavigation, type View } from './navigation'
import { currentTab, MORE_TAB, MORE_VIEWS, TAB_VIEWS } from './tabs'
import { VIEW_ICONS } from './viewIcons'

/**
 * Bottom tab bar of phone-sized windows, in place of the sidebar: Songs, Albums, Artists, Playlists, and
 * "More", a menu of the other pages. The current page's tab is marked, "More" when it is one of its pages.
 *
 * @requirement REQ-UI-012
 * @see docs/srs/07-ui.md
 */
export function TabBar() {
  const route = useNavigation((s) => s.route)
  const current = currentTab(route)
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef<HTMLButtonElement>(null)
  const show = (view: View) => {
    setMoreOpen(false)
    navigationStore.getState().show(view)
  }

  return (
    <nav className="tab-bar" aria-label="Main">
      <ul>
        {TAB_VIEWS.map((view) => {
          const Icon = VIEW_ICONS[view]
          return (
            <li key={view}>
              <button type="button" aria-current={current === view ? 'page' : undefined} onClick={() => show(view)}>
                <Icon size={24} />
                <span className="tab-label">{view}</span>
              </button>
            </li>
          )
        })}
        <li>
          <button
            ref={moreRef}
            type="button"
            aria-current={current === MORE_TAB ? 'page' : undefined}
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(!moreOpen)}
          >
            <MoreIcon size={24} />
            <span className="tab-label">{MORE_TAB}</span>
          </button>
        </li>
      </ul>
      {moreOpen && (
        <PopupMenu anchor={moreRef} label="More pages" onClose={() => setMoreOpen(false)}>
          {MORE_VIEWS.map((view) => {
            const Icon = VIEW_ICONS[view]
            return (
              <button
                key={view}
                type="button"
                role="menuitem"
                aria-current={route?.view === view ? 'page' : undefined}
                onClick={() => show(view)}
              >
                <Icon size={20} /> {view}
              </button>
            )
          })}
        </PopupMenu>
      )}
    </nav>
  )
}
