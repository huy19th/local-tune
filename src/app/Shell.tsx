import { useEffect, useRef } from 'react'
import { AlbumPage } from '../features/library/AlbumPage'
import { AlbumsView } from '../features/library/AlbumsView'
import { ArtistPage } from '../features/library/ArtistPage'
import { ArtistsView } from '../features/library/ArtistsView'
import { SongsView } from '../features/library/SongsView'
import { libraryStore } from '../features/library/store'
import { PlayerBar } from '../features/player/PlayerBar'
import { AccessBanner, NoticeBar } from '../features/sources/AccessBanner'
import { SourcesView } from '../features/sources/SourcesView'
import { sourcesStore, useSources } from '../features/sources/store'
import { navigationStore, useNavigation, VIEWS, type Route } from './navigation'

export function Shell() {
  const route = useNavigation((s) => s.route)
  const sourcesStatus = useSources((s) => s.status)
  const hasSources = useSources((s) => s.sources.length > 0)
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    void sourcesStore.getState().load()
    void libraryStore.getState().loadCounts()
    void libraryStore.getState().loadSongs()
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
                aria-current={v === route?.view ? 'page' : undefined}
                onClick={() => navigationStore.getState().show(v)}
              >
                {v}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <main className="main" ref={mainRef}>
        <AccessBanner />
        <NoticeBar />
        {route && <Page route={route} />}
      </main>
      <PlayerBar />
    </div>
  )
}

function Page({ route }: { route: Route }) {
  if ('albumKey' in route) return <AlbumPage key={route.albumKey} albumKey={route.albumKey} />
  if ('artistKey' in route) return <ArtistPage key={route.artistKey} artistKey={route.artistKey} />
  switch (route.view) {
    case 'Sources':
      return <SourcesView />
    case 'Songs':
      return <SongsView />
    case 'Albums':
      return <AlbumsView />
    case 'Artists':
      return <ArtistsView />
    default:
      return (
        <>
          <h1>{route.view}</h1>
          <p className="muted">Coming soon.</p>
        </>
      )
  }
}
