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
import { playlistsStore, usePlaylists } from '../features/playlists/store'
import { AccessBanner, NoticeBar } from '../features/sources/AccessBanner'
import { SourcesView } from '../features/sources/SourcesView'
import { sourcesStore, useSources } from '../features/sources/store'
import { Toast } from '../ui/Toast'
import { navigationStore, useNavigation, VIEWS, type Route } from './navigation'

export function Shell() {
  const route = useNavigation((s) => s.route)
  const sourcesStatus = useSources((s) => s.status)
  const hasSources = useSources((s) => s.sources.length > 0)
  const playlists = usePlaylists((s) => s.playlists)
  const mainRef = useRef<HTMLElement>(null)
  const playlistId = route && 'playlistId' in route ? route.playlistId : undefined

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
    <div className="shell">
      <nav className="nav" aria-label="Main">
        <div className="brand">Local Tune</div>
        <ul>
          {VIEWS.map((v) => (
            <li key={v}>
              <button
                type="button"
                aria-current={v === route?.view && !playlistId ? 'page' : undefined}
                onClick={() => navigationStore.getState().show(v)}
              >
                {v}
              </button>
              {/* REQ-PL-001: every playlist is listed in the navigation. */}
              {v === 'Playlists' && playlists.length > 0 && (
                <ul className="nav-playlists" aria-label="Your playlists">
                  {playlists.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        aria-current={p.id === playlistId ? 'page' : undefined}
                        onClick={() => navigationStore.getState().show({ view: 'Playlists', playlistId: p.id })}
                      >
                        {p.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </nav>
      <main className="main" ref={mainRef}>
        <AccessBanner />
        <NoticeBar />
        {route && <Page route={route} />}
      </main>
      <Toast />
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
