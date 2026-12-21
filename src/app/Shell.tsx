import { useEffect, useRef, type CSSProperties } from 'react'
import { FavoritesView } from '../features/favorites/FavoritesView'
import { favoritesStore } from '../features/favorites/store'
import { AlbumPage } from '../features/library/AlbumPage'
import { AlbumsView } from '../features/library/AlbumsView'
import { ArtistPage } from '../features/library/ArtistPage'
import { ArtistsView } from '../features/library/ArtistsView'
import { SongsView } from '../features/library/SongsView'
import { libraryStore } from '../features/library/store'
import { LyricsStage } from '../features/lyrics/LyricsStage'
import { useLyrics } from '../features/lyrics/store'
import { PlayerBar } from '../features/player/PlayerBar'
import { PlaylistPage } from '../features/playlists/PlaylistPage'
import { PlaylistsView } from '../features/playlists/PlaylistsView'
import { playlistsStore } from '../features/playlists/store'
import { SearchBar } from '../features/search/SearchBar'
import { SettingsView } from '../features/settings/SettingsView'
import { AccessBanner, NoticeBar } from '../features/sources/AccessBanner'
import { SourcesView } from '../features/sources/SourcesView'
import { sourcesStore, useSources } from '../features/sources/store'
import { TagEditor } from '../features/tags/TagEditor'
import { SidebarIcon } from '../ui/icons'
import { Toast } from '../ui/Toast'
import { navigationStore, SETTINGS_VIEW, useNavigation, VIEWS, type Route, type View } from './navigation'
import { useIsPhone } from './phone'
import { useSidebarCollapsed } from './sidebar'
import { TabBar } from './TabBar'
import { TopBar } from './TopBar'
import { VIEW_ICONS } from './viewIcons'

export function Shell() {
  const route = useNavigation((s) => s.route)
  const sourcesStatus = useSources((s) => s.status)
  const hasSources = useSources((s) => s.sources.length > 0)
  const mainRef = useRef<HTMLElement>(null)
  const lyricsExpanded = useLyrics((s) => s.expanded)
  const [sidebarCollapsed, toggleSidebar] = useSidebarCollapsed()
  const phone = useIsPhone()

  useEffect(() => {
    void sourcesStore.getState().load()
    void libraryStore.getState().loadCounts()
    void libraryStore.getState().loadSongs()
    void favoritesStore.getState().load()
    void playlistsStore.getState().load()
    // Catch-up scans for folders that never finished one — on startup and when access is restored.
    return sourcesStore.subscribe(({ sources }) => libraryStore.getState().scanUnscanned(sources))
  }, [])

  // Once sources have loaded, start on Songs — or on Sources (welcome screen) when there are no music
  // sources yet (REQ-SRC-006). Chosen once, so adding the first folder keeps the user on Sources.
  useEffect(() => {
    if (sourcesStatus === 'ready' && navigationStore.getState().route === null) {
      navigationStore.getState().show(hasSources ? 'Songs' : 'Sources')
    }
  }, [sourcesStatus, hasSources])

  // REQ-LYR-004: the page stays under the large lyrics, as it was, out of reach until they close.
  useEffect(() => {
    mainRef.current?.toggleAttribute('inert', lyricsExpanded)
  }, [lyricsExpanded])

  // Each page starts at the top.
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
  }, [route])

  return (
    <div className={sidebarCollapsed ? 'shell sidebar-collapsed' : 'shell'}>
      <nav className="nav" aria-label="Main">
        <div className="brand">
          {/* REQ-UI-023: the app icon, in the theme's text color. */}
          <span
            className="brand-icon"
            aria-hidden="true"
            style={{ '--brand-icon': `url("${import.meta.env.BASE_URL}favicon.svg")` } as CSSProperties}
          />
          <span className="brand-name">Local Tune</span>
        </div>
        <ul id="nav-views">
          {VIEWS.map((v) => (
            <NavItem key={v} view={v} current={v === route?.view} />
          ))}
        </ul>
        {/* REQ-UI-004: below the views, set apart from them. */}
        <ul id="nav-settings" className="nav-settings">
          <NavItem view={SETTINGS_VIEW} current={route?.view === SETTINGS_VIEW} />
        </ul>
        {/* REQ-UI-001 */}
        <button
          type="button"
          className="nav-toggle"
          aria-expanded={!sidebarCollapsed}
          aria-controls="nav-views nav-settings"
          onClick={toggleSidebar}
        >
          <SidebarIcon size={22} />
          <span className="nav-label">{sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
        </button>
      </nav>
      <main className="main" ref={mainRef}>
        {/* REQ-UI-021: on every page; the search (REQ-LIB-007) not on Sources, which lists only a few folders, nor on
            Settings (REQ-UI-004). */}
        {route && (
          <TopBar>{route.view !== 'Sources' && route.view !== SETTINGS_VIEW && <SearchBar route={route} />}</TopBar>
        )}
        <AccessBanner />
        <NoticeBar />
        {route && <Page route={route} />}
      </main>
      <LyricsStage />
      <Toast />
      <TagEditor />
      <PlayerBar />
      {/* REQ-UI-012: on phones, in place of the sidebar (hidden by mobile.css); none on the welcome screen. */}
      {phone && hasSources && <TabBar />}
    </div>
  )
}

function NavItem({ view, current }: { view: View; current: boolean }) {
  const Icon = VIEW_ICONS[view]
  return (
    <li>
      <button
        type="button"
        aria-current={current ? 'page' : undefined}
        onClick={() => navigationStore.getState().show(view)}
      >
        <Icon size={22} />
        <span className="nav-label">{view}</span>
      </button>
    </li>
  )
}

function Page({ route }: { route: Route }) {
  if ('albumKey' in route) return <AlbumPage key={route.albumKey} albumKey={route.albumKey} />
  if ('artistKey' in route) return <ArtistPage key={route.artistKey} artistKey={route.artistKey} />
  if ('playlistId' in route) return <PlaylistPage key={route.playlistId} playlistId={route.playlistId} />
  switch (route.view) {
    case 'Sources':
      return <SourcesView />
    case 'Songs':
      return <SongsView />
    case 'Albums':
      return <AlbumsView />
    case 'Artists':
      return <ArtistsView />
    case 'Favorites':
      return <FavoritesView />
    case 'Playlists':
      return <PlaylistsView />
    case 'Settings':
      return <SettingsView />
  }
}
