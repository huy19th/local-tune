import { useEffect, useRef } from 'react'
import { FavoritesView } from '../features/favorites/FavoritesView'
import { favoritesStore } from '../features/favorites/store'
import { AlbumPage } from '../features/library/AlbumPage'
import { AlbumsView } from '../features/library/AlbumsView'
import { ArtistPage } from '../features/library/ArtistPage'
import { ArtistsView } from '../features/library/ArtistsView'
import { SongsView } from '../features/library/SongsView'
import { libraryStore } from '../features/library/store'
import { PlayerBar } from '../features/player/PlayerBar'
import { PlaylistPage } from '../features/playlists/PlaylistPage'
import { PlaylistsView } from '../features/playlists/PlaylistsView'
import { playlistsStore } from '../features/playlists/store'
import { SearchBar } from '../features/search/SearchBar'
import { AccessBanner, NoticeBar } from '../features/sources/AccessBanner'
import { SourcesView } from '../features/sources/SourcesView'
import { sourcesStore, useSources } from '../features/sources/store'
import { TagEditor } from '../features/tags/TagEditor'
import { SidebarIcon } from '../ui/icons'
import { Toast } from '../ui/Toast'
import { navigationStore, useNavigation, VIEWS, type Route } from './navigation'
import { useSidebarCollapsed } from './sidebar'
import { VIEW_ICONS } from './viewIcons'

export function Shell() {
  const route = useNavigation((s) => s.route)
  const sourcesStatus = useSources((s) => s.status)
  const hasSources = useSources((s) => s.sources.length > 0)
  const mainRef = useRef<HTMLElement>(null)
  const [sidebarCollapsed, toggleSidebar] = useSidebarCollapsed()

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

  // Each page starts at the top.
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
  }, [route])

  return (
    <div className={sidebarCollapsed ? 'shell sidebar-collapsed' : 'shell'}>
      <nav className="nav" aria-label="Main">
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={34} height={34} />
          <span className="brand-name">Local Tune</span>
        </div>
        <ul id="nav-views">
          {VIEWS.map((v) => {
            const Icon = VIEW_ICONS[v]
            return (
              <li key={v}>
                <button
                  type="button"
                  aria-current={v === route?.view ? 'page' : undefined}
                  onClick={() => navigationStore.getState().show(v)}
                >
                  <Icon size={26} />
                  <span className="nav-label">{v}</span>
                </button>
              </li>
            )
          })}
        </ul>
        {/* REQ-UI-001 */}
        <button
          type="button"
          className="nav-toggle"
          aria-expanded={!sidebarCollapsed}
          aria-controls="nav-views"
          onClick={toggleSidebar}
        >
          <SidebarIcon size={26} />
          <span className="nav-label">{sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
        </button>
      </nav>
      <main className="main" ref={mainRef}>
        {/* REQ-LIB-007: not on Sources, which lists only a few folders. */}
        {route && route.view !== 'Sources' && <SearchBar route={route} />}
        <AccessBanner />
        <NoticeBar />
        {route && <Page route={route} />}
      </main>
      <Toast />
      <TagEditor />
      <PlayerBar />
    </div>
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
  }
}
